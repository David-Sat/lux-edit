import { IncomingMessage, ServerResponse } from 'node:http';
import { VisualEditBatch, formatBatchSummary } from '@visual-edit/core';
import { ApiRouteContext, clampTimeoutMs, readJsonBody, sendJson } from './routes-context.js';

interface HookRequestBody {
  harness?: string;
  sessionId?: string;
  event?: 'PostToolUse' | 'Stop' | 'SessionEnd' | 'Interrupt' | 'PreInvocation' | 'Wait';
  seenCursor?: number;
  waitMs?: unknown;
  waiterId?: string;
}

function isLeaseOwnerSession(
  lease: { connected: boolean; sessionId?: string },
  sessionId: string
): boolean {
  return Boolean(
    lease.connected &&
      (!lease.sessionId ||
        lease.sessionId === sessionId ||
        lease.sessionId === 'default' ||
        lease.sessionId === 'waiter')
  );
}

function buildInterruptionReason(batch: VisualEditBatch, event: string, harness: string): string {
  const summary = formatBatchSummary(batch);
  const antigravityNote =
    event === 'Wait' || harness === 'antigravity'
      ? '\nBefore ending your turn in Antigravity, launch `npx lux-edit hook wait` (`WaitMsBeforeAsync: 500`, `IsDaemon: false`).'
      : '';

  return `[LUX VISUAL REVIEW INTERRUPTION]
New visual feedback arrived from the browser. Handle independent items in the same turn (replying to a question on one pin doesn't block applying unrelated edits).${antigravityNote}

---
${summary}
---`;
}

export async function handleHooksRoute(
  req: IncomingMessage,
  res: ServerResponse,
  ctx: ApiRouteContext
): Promise<boolean> {
  try {
    const payload = await readJsonBody<HookRequestBody>(req);
    const harness = String(payload.harness || 'unknown');
    const sessionId = String(payload.sessionId || 'default');
    const event = payload.event || 'Stop';
    const seenCursor = typeof payload.seenCursor === 'number' ? payload.seenCursor : undefined;
    const waitMs = clampTimeoutMs(payload.waitMs, 25000, 100, 60000);
    const waiterId = typeof payload.waiterId === 'string' ? payload.waiterId : undefined;

    const lease = ctx.eventStore.registerHookEvent({
      harness,
      sessionId,
      event,
      seenCursor,
    });

    if (event === 'SessionEnd' || event === 'Interrupt') {
      sendJson(res, { listening: false });
      return true;
    }

    if (event === 'PostToolUse') {
      sendJson(res, { listening: true, lease });
      return true;
    }

    if (event === 'PreInvocation') {
      if (!isLeaseOwnerSession(lease, sessionId)) {
        sendJson(res, { listening: false, feedbackAvailable: false });
        return true;
      }

      const pending = ctx.eventStore.getSubmittedPendingReview({
        port: ctx.port,
        appId: ctx.appId,
        basePath: ctx.basePath,
        afterCursor: lease.seenCursor,
      });
      if (!pending) {
        sendJson(res, { listening: true, feedbackAvailable: false });
        return true;
      }

      const summary = formatBatchSummary(pending);
      const reason = `[LUX VISUAL REVIEW INTERRUPTION]
Pending visual feedback from the browser is ready to be applied alongside the user's message.

${summary}`;

      sendJson(res, {
        listening: true,
        feedbackAvailable: true,
        cursor: pending.latestCursor ?? ctx.eventStore.getLatestCursor(),
        sessionId: pending.id,
        revisionHash: pending.revisionHash,
        reason,
      });
      return true;
    }

    // Strict Session Affinity: only the session that bound the lease via PostToolUse (or background Wait) may hold on Stop.
    if (event === 'Stop' && !isLeaseOwnerSession(lease, sessionId)) {
      sendJson(res, {
        listening: false,
        feedbackAvailable: false,
        ignored: true,
        reason: 'Session does not own visual review lease',
      });
      return true;
    }

    if (event === 'Stop' || event === 'Wait') {
      const waitResult = await ctx.eventStore.waitForFeedback({
        afterCursor: lease.seenCursor,
        timeoutMs: waitMs,
        waiterId,
        source: event === 'Wait' ? 'background_waiter' : 'stop_hook',
      });

      if (waitResult.superseded) {
        sendJson(res, {
          listening: false,
          feedbackAvailable: false,
          superseded: true,
        });
        return true;
      }

      if (waitResult.ended) {
        sendJson(res, {
          listening: false,
          feedbackAvailable: false,
          endedByUser: true,
        });
        return true;
      }

      if (waitResult.batch) {
        const b = waitResult.batch;
        sendJson(res, {
          listening: true,
          feedbackAvailable: true,
          cursor: waitResult.cursor,
          sessionId: b.id,
          revisionHash: b.revisionHash,
          reviewMode: ctx.eventStore.getReviewMode(),
          connectedClients: ctx.wsHub.getConnectedClientCount(),
          reason: buildInterruptionReason(b, event, harness),
        });
        return true;
      }

      sendJson(res, {
        listening: true,
        feedbackAvailable: false,
        cursor: waitResult.cursor,
        reviewMode: ctx.eventStore.getReviewMode(),
        connectedClients: ctx.wsHub.getConnectedClientCount(),
      });
      return true;
    }

    sendJson(res, { listening: lease.connected, lease });
  } catch {
    sendJson(res, { error: 'Invalid hook payload' }, 400);
  }
  return true;
}
