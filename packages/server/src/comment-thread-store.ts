import fs from 'node:fs';
import path from 'node:path';
import {
  CommentAnnotation,
  CommentThreadMessage,
  VisualEditBatch,
  WebSocketMessage,
  computeBatchRevisionHash,
  getAnnotationLastActivityAt,
  hasAgentReply,
  isAnnotationAwaitingAgent,
} from '@visual-edit/core';

export interface CommentThreadStoreContext {
  loadSessionsFromDisk: () => void;
  saveSessionsToDisk: () => void;
  getSessions: () => Map<string, VisualEditBatch>;
  getSession: (id: string) => VisualEditBatch | undefined;
  hasSessionContent: (batch: VisualEditBatch) => boolean;
  hasPendingAgentWork: (batch: VisualEditBatch) => boolean;
  notify: (type: WebSocketMessage['type'], id: string, payload: unknown) => void;
  nextCursor: () => number;
  onSessionImplemented: () => void;
  updateSeenCursor: (cursor: number) => void;
}

export interface ReplyToCommentResult {
  ok: boolean;
  error?: string;
  annotation?: CommentAnnotation;
  reply?: CommentThreadMessage;
  sessionRemainingPending?: boolean;
}

export interface CreateAgentCommentResult {
  ok: boolean;
  error?: string;
  annotation?: CommentAnnotation;
}

const MAX_STORED_THREADS = 50;

function mergeThreadMessages(
  existing: CommentThreadMessage[] | undefined,
  incoming: CommentThreadMessage[] | undefined
): CommentThreadMessage[] {
  const merged: CommentThreadMessage[] = [];
  const seen = new Set<string>();
  for (const msg of existing || []) {
    if (msg?.id && !seen.has(msg.id)) {
      seen.add(msg.id);
      merged.push(msg);
    }
  }
  for (const msg of incoming || []) {
    if (msg?.id && !seen.has(msg.id)) {
      seen.add(msg.id);
      merged.push(msg);
    }
  }
  return merged;
}

/** Persists active pin Q&A threads across session resolution and page reloads until resolved by the user. */
export class CommentThreadStore {
  private threads = new Map<string, CommentAnnotation>();

  constructor(
    private readonly threadsPath: string,
    private readonly ctx: CommentThreadStoreContext
  ) {
    this.loadThreadsFromDisk();
  }

  public loadThreadsFromDisk(): void {
    try {
      if (!fs.existsSync(this.threadsPath)) {
        return;
      }
      const raw = fs.readFileSync(this.threadsPath, 'utf-8').trim();
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        this.threads.clear();
        for (const item of parsed) {
          if (item && item.id) {
            this.threads.set(item.id, item as CommentAnnotation);
          }
        }
      }
    } catch {
      // Intentionally silent on corrupt/unreadable cache file
    }
  }

  public saveThreadsToDisk(): void {
    try {
      const dataDir = path.dirname(this.threadsPath);
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      const sorted = Array.from(this.threads.values()).sort(
        (a, b) => getAnnotationLastActivityAt(a) - getAnnotationLastActivityAt(b)
      );
      const data = sorted.slice(-MAX_STORED_THREADS);
      const tempPath = `${this.threadsPath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tempPath, JSON.stringify(data, null, 2) + '\n', 'utf-8');
      fs.renameSync(tempPath, this.threadsPath);
    } catch {
      // Intentionally silent on disk write error
    }
  }

  public getThreads(): CommentAnnotation[] {
    this.loadThreadsFromDisk();
    return Array.from(this.threads.values()).sort(
      (a, b) => getAnnotationLastActivityAt(b) - getAnnotationLastActivityAt(a)
    );
  }

  public getThread(id: string): CommentAnnotation | undefined {
    this.loadThreadsFromDisk();
    return this.threads.get(id);
  }

  private findAnnotationInSessions(
    annotationId: string,
    preferredSessionId?: string
  ): { session: VisualEditBatch; annotation: CommentAnnotation } | null {
    const sessions = this.ctx.getSessions();
    if (preferredSessionId) {
      const preferred = sessions.get(preferredSessionId);
      const match = preferred?.annotations?.find((a) => a.id === annotationId);
      if (preferred && match) {
        return { session: preferred, annotation: match };
      }
    }

    const sortedSessions = Array.from(sessions.values()).sort((a, b) => b.timestamp - a.timestamp);
    for (const session of sortedSessions) {
      const match = session.annotations?.find((a) => a.id === annotationId);
      if (match) {
        return { session, annotation: match };
      }
    }
    return null;
  }

  public createAgentComment(input: {
    targetSelector: string;
    message: string;
    agentId?: string;
    pathname?: string;
    open?: boolean;
  }): CreateAgentCommentResult {
    const targetSelector = input.targetSelector.trim();
    const message = input.message.trim();
    if (!targetSelector || !message) {
      return { ok: false, error: 'targetSelector and non-empty message are required' };
    }

    this.loadThreadsFromDisk();

    const now = Date.now();
    const cursor = this.ctx.nextCursor();
    const annotation: CommentAnnotation = {
      id: `ann_agent_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: now,
      type: 'element',
      targetSelector,
      pathname: input.pathname?.trim() || '/',
      comment: message,
      author: 'agent',
      agentId: input.agentId?.trim() || 'LUX Agent',
      cursor,
      thread: [],
      answeredAt: now,
      hasUnreadReply: true,
      autoOpen: Boolean(input.open),
    };

    this.threads.set(annotation.id, annotation);
    this.saveThreadsToDisk();
    this.ctx.updateSeenCursor(cursor);
    this.ctx.notify('COMMENT_REPLY', annotation.id, {
      annotation,
      open: Boolean(input.open),
    });

    return {
      ok: true,
      annotation,
    };
  }

  public replyToComment(input: {
    annotationId: string;
    message: string;
    agentId?: string;
    sessionId?: string;
    open?: boolean;
  }): ReplyToCommentResult {
    const message = input.message.trim();
    if (!input.annotationId || !message) {
      return { ok: false, error: 'annotationId and non-empty message are required' };
    }

    this.loadThreadsFromDisk();
    this.ctx.loadSessionsFromDisk();

    const sessionMatch = this.findAnnotationInSessions(input.annotationId, input.sessionId);
    const existingThread = this.threads.get(input.annotationId);
    const baseAnn = sessionMatch?.annotation || existingThread;

    if (!baseAnn) {
      return { ok: false, error: `Comment annotation "${input.annotationId}" not found` };
    }

    const now = Date.now();
    const cursor = this.ctx.nextCursor();
    const reply: CommentThreadMessage = {
      id: `msg_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      author: 'agent',
      agentId: input.agentId?.trim() || 'LUX Agent',
      message,
      timestamp: now,
      cursor,
    };

    const mergedExisting = mergeThreadMessages(existingThread?.thread, sessionMatch?.annotation.thread);
    const updatedThread = [...mergedExisting, reply];
    const updatedAnn: CommentAnnotation = {
      ...baseAnn,
      thread: updatedThread,
      answeredAt: now,
      hasUnreadReply: true,
      autoOpen: Boolean(input.open),
    };

    this.threads.set(updatedAnn.id, updatedAnn);
    this.saveThreadsToDisk();

    let sessionRemainingPending = false;
    let sessionsDirty = false;
    const completedSessions: VisualEditBatch[] = [];

    for (const session of this.ctx.getSessions().values()) {
      const idx = session.annotations?.findIndex((a) => a.id === input.annotationId) ?? -1;
      if (idx === -1 || !session.annotations) continue;

      session.annotations[idx] = { ...updatedAnn };
      session.latestCursor = Math.max(session.latestCursor || 0, cursor);
      session.revisionHash = computeBatchRevisionHash(session);
      sessionsDirty = true;

      if (session.status !== 'implemented' && session.status !== 'resolved') {
        const remaining = this.ctx.hasPendingAgentWork(session);
        if (remaining) {
          sessionRemainingPending = true;
        } else {
          session.status = 'implemented';
          session.claim = undefined;
          completedSessions.push(session);
        }
      }
    }

    if (sessionsDirty) {
      this.ctx.saveSessionsToDisk();
    }

    for (const completed of completedSessions) {
      this.ctx.onSessionImplemented();
      this.ctx.notify('STATUS_CHANGE', completed.id, {
        status: 'implemented',
        replies: completed.replies || [],
        verificationTargets: [],
      });
    }

    this.ctx.updateSeenCursor(cursor);
    this.ctx.notify('COMMENT_REPLY', updatedAnn.id, {
      annotation: updatedAnn,
      reply,
      open: Boolean(input.open),
    });

    return {
      ok: true,
      annotation: updatedAnn,
      reply,
      sessionRemainingPending,
    };
  }

  public recordUserFollowUp(input: {
    annotationId: string;
    message: string;
    messageId?: string;
    timestamp?: number;
    sessionId?: string;
  }): CommentAnnotation | null {
    const message = input.message.trim();
    if (!input.annotationId || !message) return null;

    this.loadThreadsFromDisk();
    this.ctx.loadSessionsFromDisk();

    const sessionMatch = this.findAnnotationInSessions(input.annotationId, input.sessionId);
    const existingThread = this.threads.get(input.annotationId);
    const baseAnn = existingThread || sessionMatch?.annotation;
    if (!baseAnn) return null;

    const now = input.timestamp || Date.now();
    const messageId = input.messageId || `msg_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const existingMsgs = baseAnn.thread || [];

    let updatedMsgs = existingMsgs;
    if (!existingMsgs.some((m) => m.id === messageId)) {
      const followUp: CommentThreadMessage = {
        id: messageId,
        author: 'user',
        message,
        timestamp: now,
        cursor: this.ctx.nextCursor(),
      };
      updatedMsgs = [...existingMsgs, followUp];
    }

    const updatedAnn: CommentAnnotation = {
      ...baseAnn,
      thread: updatedMsgs,
      hasUnreadReply: false,
      autoOpen: false,
    };

    if (hasAgentReply(updatedAnn)) {
      this.threads.set(updatedAnn.id, updatedAnn);
      this.saveThreadsToDisk();
    }

    if (sessionMatch?.session.annotations) {
      const idx = sessionMatch.session.annotations.findIndex((a) => a.id === input.annotationId);
      if (idx !== -1) {
        sessionMatch.session.annotations[idx] = { ...updatedAnn };
        this.ctx.saveSessionsToDisk();
      }
    }

    return updatedAnn;
  }

  public syncThreadsFromBatch(batch: VisualEditBatch): void {
    if (!batch.annotations || batch.annotations.length === 0) return;
    this.loadThreadsFromDisk();
    let changed = false;

    for (const ann of batch.annotations) {
      const existing = this.threads.get(ann.id);
      if (!existing && !hasAgentReply(ann)) continue;

      const merged = mergeThreadMessages(existing?.thread, ann.thread);
      const latestIsUser = merged.length > 0 && merged[merged.length - 1].author === 'user';
      const answeredAt = Math.max(
        existing?.answeredAt || 0,
        ann.answeredAt || 0,
        ...merged.filter((m) => m.author === 'agent').map((m) => m.timestamp)
      );

      if (existing?.author && !ann.author) {
        ann.author = existing.author;
      }
      if (existing?.agentId && !ann.agentId) {
        ann.agentId = existing.agentId;
      }
      ann.thread = merged;
      if (answeredAt > 0) {
        ann.answeredAt = answeredAt;
      }
      ann.hasUnreadReply = latestIsUser ? false : (existing?.hasUnreadReply ?? ann.hasUnreadReply);
      ann.autoOpen = latestIsUser ? false : (existing?.autoOpen ?? ann.autoOpen);

      const prevJson = existing ? JSON.stringify(existing.thread || []) : '';
      const nextJson = JSON.stringify(merged);
      if (!existing || prevJson !== nextJson || existing.comment !== ann.comment) {
        this.threads.set(ann.id, { ...ann });
        changed = true;
      }
    }

    if (changed) {
      this.saveThreadsToDisk();
    }
  }

  public resolveThread(annotationId: string, sessionId?: string): boolean {
    if (!annotationId) return false;
    this.loadThreadsFromDisk();
    this.ctx.loadSessionsFromDisk();

    let resolved = false;
    if (this.threads.delete(annotationId)) {
      resolved = true;
      this.saveThreadsToDisk();
    }

    const sessions = this.ctx.getSessions();
    let sessionsDirty = false;
    for (const [id, session] of sessions.entries()) {
      const shouldCheck =
        session.status !== 'implemented' && session.status !== 'resolved' ||
        (sessionId !== undefined && id === sessionId);
      if (!shouldCheck || !session.annotations) continue;

      const filtered = session.annotations.filter((a) => a.id !== annotationId);
      if (filtered.length !== session.annotations.length) {
        resolved = true;
        sessionsDirty = true;
        session.annotations = filtered;
        if (!this.ctx.hasSessionContent(session)) {
          sessions.delete(id);
        } else {
          session.revisionHash = computeBatchRevisionHash(session);
        }
      }
    }

    if (sessionsDirty) {
      this.ctx.saveSessionsToDisk();
    }

    if (resolved) {
      this.ctx.notify('COMMENT_RESOLVED', annotationId, { annotationId });
    }
    return resolved;
  }

  public isAnnotationAwaitingAgent(ann: CommentAnnotation): boolean {
    return isAnnotationAwaitingAgent(ann);
  }
}
