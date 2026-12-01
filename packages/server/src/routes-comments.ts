import { IncomingMessage, ServerResponse } from 'node:http';
import { ApiRouteContext, readJsonBody, sendJson } from './routes-context.js';

interface CommentsRequestBody {
  action?: 'reply' | 'followUp' | 'resolve';
  annotationId?: string;
  sessionId?: string;
  message?: string;
  agentId?: string;
  messageId?: string;
  timestamp?: number;
}

export async function handleCommentsRoute(
  req: IncomingMessage,
  res: ServerResponse,
  ctx: ApiRouteContext
): Promise<boolean> {
  if (req.method === 'GET') {
    sendJson(res, ctx.eventStore.getCommentThreads());
    return true;
  }

  if (req.method !== 'POST') {
    return false;
  }

  try {
    const body = await readJsonBody<CommentsRequestBody>(req);
    const annotationId = typeof body.annotationId === 'string' ? body.annotationId.trim() : '';

    if (body.action === 'resolve') {
      if (!annotationId) {
        sendJson(res, { success: false, error: 'annotationId is required' }, 400);
        return true;
      }
      const resolved = ctx.eventStore.resolveCommentThread(annotationId, body.sessionId);
      sendJson(res, { success: resolved, annotationId });
      return true;
    }

    if (body.action === 'followUp') {
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (!annotationId || !message) {
        sendJson(res, { success: false, error: 'annotationId and message are required' }, 400);
        return true;
      }
      const updated = ctx.eventStore.recordCommentFollowUp({
        annotationId,
        message,
        messageId: body.messageId,
        timestamp: body.timestamp,
        sessionId: body.sessionId,
      });
      if (!updated) {
        sendJson(res, { success: false, error: `Comment annotation "${annotationId}" not found` }, 404);
        return true;
      }
      sendJson(res, { success: true, annotation: updated });
      return true;
    }

    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!annotationId || !message) {
      sendJson(res, { success: false, error: 'annotationId and non-empty message are required' }, 400);
      return true;
    }

    const result = ctx.eventStore.replyToComment({
      annotationId,
      message,
      agentId: body.agentId,
      sessionId: body.sessionId,
    });

    if (!result.ok) {
      sendJson(res, { success: false, error: result.error }, 404);
      return true;
    }

    sendJson(res, {
      success: true,
      annotation: result.annotation,
      reply: result.reply,
      sessionRemainingPending: result.sessionRemainingPending,
    });
  } catch {
    sendJson(res, { success: false, error: 'Invalid comments payload' }, 400);
  }
  return true;
}
