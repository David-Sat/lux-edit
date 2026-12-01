import type { CommentAnnotation, CommentThreadMessage } from './types.js';

/** Returns true if an annotation has received at least one agent reply in its thread. */
export function hasAgentReply(ann: Pick<CommentAnnotation, 'thread'> | null | undefined): boolean {
  return Boolean(ann?.thread?.some((m) => m.author === 'agent'));
}

/**
 * Returns true when an annotation needs agent attention:
 * either it has never been answered, or its latest thread message is a user follow-up.
 */
export function isAnnotationAwaitingAgent(ann: Pick<CommentAnnotation, 'thread'> | null | undefined): boolean {
  const thread = ann?.thread;
  if (!thread || thread.length === 0) return true;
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

/** Returns the timestamp of the latest message or creation of an annotation. */
export function getAnnotationLastActivityAt(
  ann: Pick<CommentAnnotation, 'timestamp' | 'thread'>
): number {
  const thread = ann.thread;
  if (!thread || thread.length === 0) return ann.timestamp;
  return Math.max(ann.timestamp, ...thread.map((m) => m.timestamp));
}
