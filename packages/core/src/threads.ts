import type { CommentAnnotation, CommentThreadMessage } from './types.js';

/** Returns true if the pin itself was initiated by an agent. */
export function isAgentAuthoredComment(
  ann: Pick<CommentAnnotation, 'author'> | null | undefined
): boolean {
  return ann?.author === 'agent';
}

/** Returns true if an annotation has received an agent reply or was initiated by an agent. */
export function hasAgentReply(
  ann: Pick<CommentAnnotation, 'author' | 'thread'> | null | undefined
): boolean {
  return Boolean(ann?.author === 'agent' || ann?.thread?.some((m) => m.author === 'agent'));
}

/**
 * Returns true when an annotation needs agent attention:
 * either a user pin that has never been answered, or its latest thread message is a user follow-up.
 */
export function isAnnotationAwaitingAgent(
  ann: Pick<CommentAnnotation, 'author' | 'thread'> | null | undefined
): boolean {
  const thread = ann?.thread;
  if (!thread || thread.length === 0) {
    return ann?.author !== 'agent';
  }
  return thread[thread.length - 1].author === 'user';
}

/** Returns the most recent agent reply in an annotation's thread, if any. */
export function getLatestAgentMessage(
  ann: Pick<CommentAnnotation, 'thread'> | null | undefined
): CommentThreadMessage | undefined {
  const thread = ann?.thread;
  if (!thread || thread.length === 0) return undefined;
  for (let i = thread.length - 1; i >= 0; i--) {
    if (thread[i].author === 'agent') {
      return thread[i];
    }
  }
  return undefined;
}

/** Returns the latest agent activity message ID, or the annotation ID itself if initiated by an agent with no replies yet. */
export function getLatestAgentActivityId(
  ann: Pick<CommentAnnotation, 'id' | 'author' | 'thread'> | null | undefined
): string | undefined {
  return getLatestAgentMessage(ann)?.id ?? (ann?.author === 'agent' ? ann.id : undefined);
}

/** Returns the timestamp of the latest message or creation of an annotation. */
export function getAnnotationLastActivityAt(
  ann: Pick<CommentAnnotation, 'timestamp' | 'thread'>
): number {
  const thread = ann.thread;
  if (!thread || thread.length === 0) return ann.timestamp;
  return Math.max(ann.timestamp, ...thread.map((m) => m.timestamp));
}
