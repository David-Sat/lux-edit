import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  formatBatchSummary,
  API_ROUTES,
  checkForUpdates,
  ReviewMode,
  SessionSummary,
  VisualEditBatch,
} from '@visual-edit/core';
import {
  LuxServerBridge,
  READ_ONLY_ANNOTATIONS,
  WRITE_IDEMPOTENT_ANNOTATIONS,
  hasPendingContent,
  extractBatchImagesAndSanitize,
  fetchServerStatus,
  fetchSessionsFromRunningServer,
} from './server-bridge.js';

/** Registers the `lux://pending-review` MCP resource and `lux_apply_review` prompt. */
export function registerReviewResourcesAndPrompts(server: McpServer, bridge: LuxServerBridge): void {
  server.registerResource(
    'pending-review',
    'lux://pending-review',
    {
      description: 'Active visual review session, comments, voice walkthroughs, variant decisions, and style edits from the browser overlay',
      mimeType: 'text/markdown',
    },
    async (uri) => {
      const batch = await bridge.resolvePendingBatch({ claim: false });
      if (!hasPendingContent(batch)) {
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: 'text/markdown',
              text: 'No pending visual edits or comments found.',
            },
          ],
        };
      }

      const summary = formatBatchSummary(batch);
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'text/markdown',
            text: `### Visual review and comments (Session: ${batch.id})\n\n${summary}\n\n### Raw payload:\n\`\`\`json\n${JSON.stringify(batch, null, 2)}\n\`\`\``,
          },
        ],
      };
    }
  );

  server.registerPrompt(
    'lux_apply_review',
    {
      title: 'Apply visual review',
      description: 'Apply pending visual edits, voice walkthroughs, variant decisions, and comments from the browser overlay to your codebase',
    },
    async () => {
      const batch = await bridge.resolvePendingBatch({ claim: true });
      let contextText = 'No pending visual edits or comments found.';
      if (hasPendingContent(batch)) {
        const summary = formatBatchSummary(batch);
        contextText = `Feedback from session ${batch.id}:\n\n${summary}\n\nRaw batch:\n\`\`\`json\n${JSON.stringify(batch, null, 2)}\n\`\`\``;
      }

      return {
        description: 'Review and implement user visual edits and annotations',
        messages: [
          {
            role: 'user' as const,
            content: {
              type: 'text' as const,
              text: `Review and apply the following visual edits and annotations from the lux browser overlay to the project codebase:\n\n${contextText}\n\nUpdate the relevant component files, styling, and copy, verify with \`lux_capture_visual\` if needed, and call \`lux_resolve_review\` when done.`,
            },
          },
        ],
      };
    }
  );
}

/** Resolves a review session on the live server first, falling back to local disk EventStore if offline. */
export async function resolveSessionOnServerOrStore(opts: {
  bridge: LuxServerBridge;
  sessionId: string;
  status: 'implemented' | 'resolved';
  reply?: string;
  expectedHash?: string;
  modifiedSelectors?: string[];
  workspaceDir?: string;
  serverUrl?: string;
}): Promise<{ ok: true; updated: boolean } | { ok: false; errorText: string }> {
  const { bridge, sessionId, status, reply, expectedHash, modifiedSelectors, workspaceDir, serverUrl } = opts;
  const store = bridge.resolveEventStore(workspaceDir);
  const targetUrl = bridge.resolveTargetServerUrl({ workspaceDir, serverUrl });

  if (targetUrl) {
    try {
      const res = await fetch(`${targetUrl}${API_ROUTES.STATUS}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'resolve',
          sessionId,
          status,
          reply,
          expectedHash,
          modifiedSelectors,
        }),
        signal: AbortSignal.timeout(800),
      });
      if (res.status === 409) {
        const conflictData = (await res.json()) as { currentHash?: string };
        return {
          ok: false,
          errorText: `Stale revision conflict on live server for session "${sessionId}": expected hash "${expectedHash}", current hash is "${conflictData?.currentHash}". Call \`lux_get_pending_review\` to read the newest user feedback.`,
        };
      }
      if (res.status === 400) {
        const errData = (await res.json()) as { error?: string };
        return {
          ok: false,
          errorText: errData?.error || `Failed to resolve session "${sessionId}" on live server.`,
        };
      }
      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as { updated?: boolean };
        if (data?.updated !== false) {
          return { ok: true, updated: true };
        }
      }
    } catch {
      // Live server unreachable; fall back to local EventStore update below.
    }
  }

  const localResult = store.updateStatus(
    sessionId,
    status,
    reply ? { agentId: 'agent', message: reply } : undefined,
    { expectedHash, modifiedSelectors }
  );

  if (localResult.staleConflict) {
    return {
      ok: false,
      errorText: `Stale revision conflict on session "${sessionId}": expected hash "${expectedHash}", but current hash is "${localResult.currentHash}". The user added new edits or comments while you were working. Call \`lux_get_pending_review\` to inspect the latest changes before resolving.`,
    };
  }

  return { ok: true, updated: localResult.updated };
}

/** Formats a claimed or fetched review batch cleanly for agent consumption. */
function formatPendingReviewContent(
  batch: VisualEditBatch,
  options: {
    reviewMode: ReviewMode;
    hookConnected: boolean;
    latestCursor?: number;
    includeRawJson?: boolean;
    updateNotice?: string;
  }
) {
  const summary = formatBatchSummary(batch);
  const nextCursor = batch.latestCursor ?? options.latestCursor ?? 0;
  const revHash = batch.revisionHash || '';
  const nextStepHint = `\n\n### Next Steps for Agent\n- Apply the requested code changes to the project files (or propose interactive choices via \`lux_propose_variants\`).\n- To answer a question directly on a comment pin (without closing it), call \`lux_reply_to_comment({ annotationId, message })\` using the pin's \`id: ...\`.\n- To visually verify changes in the live browser, call \`lux_capture_visual\`.\n- When code changes are finished, call \`lux_resolve_review\` with \`sessionId: "${batch.id}"\` and \`expectedHash: "${revHash}"\`.\n- To wait for follow-up browser feedback over MCP, call \`lux_wait_for_feedback\` with \`afterCursor: ${nextCursor}\`.`;

  const { imageItems, sanitizedBatch } = extractBatchImagesAndSanitize({
    ...batch,
    nextCursor,
    reviewMode: options.reviewMode,
    liveHookConnected: options.hookConnected,
  });

  const rawPayloadSection = options.includeRawJson
    ? `\n\n### Raw payload:\n\`\`\`json\n${JSON.stringify(sanitizedBatch, null, 2)}\n\`\`\``
    : '';

  return {
    content: [
      ...imageItems,
      {
        type: 'text' as const,
        text: `### Visual review and comments (Session: ${batch.id})\n\n${summary}${nextStepHint}${rawPayloadSection}${options.updateNotice || ''}`,
      },
    ],
  };
}

/** Registers pending review reading, long-polling, session inspection, and resolution MCP tools. */
export function registerReviewTools(server: McpServer, bridge: LuxServerBridge, mcpPkgVersion: string): void {
  const reviewParams = {
    workspaceDir: z
      .string()
      .optional()
      .describe('Absolute path to your project workspace. Pass this so lux reads the right .visual-edit data when started from a global plugin.'),
    serverUrl: z
      .string()
      .optional()
      .describe('URL of the running lux review server, for example http://127.0.0.1:4320.'),
    afterCursor: z
      .number()
      .int()
      .optional()
      .describe('Optional delivery cursor from a previous read. Only returns feedback newer than this cursor.'),
    waitForFeedbackMs: z
      .number()
      .int()
      .min(0)
      .max(30000)
      .optional()
      .describe('Optional long-poll wait in milliseconds (up to 30000ms) to wait for incoming Live/Batch browser feedback.'),
    includeRawJson: z
      .boolean()
      .optional()
      .default(false)
      .describe('Whether to append full raw JSON batch payload beneath the markdown summary. Defaults to false to minimize token consumption.'),
  };

  const getPendingReviewHandler = async (args?: {
    workspaceDir?: string;
    serverUrl?: string;
    afterCursor?: number;
    waitForFeedbackMs?: number;
    includeRawJson?: boolean;
  }) => {
    let updateNotice = '';
    try {
      const update = await checkForUpdates(mcpPkgVersion);
      if (update.updateAvailable) {
        updateNotice = `\n\n*(Note: A newer version of lux-edit (v${update.latestVersion}) is available. Run \`lux update\` to upgrade.)*`;
      }
    } catch {
      // Version check is best-effort and must not block review retrieval.
    }

    const targetUrl = bridge.resolveTargetServerUrl(args);
    const [batch, serverStatus] = await Promise.all([
      bridge.resolvePendingBatch({ ...args, claim: true }),
      targetUrl ? fetchServerStatus(targetUrl) : Promise.resolve(null),
    ]);

    const reviewMode = batch?.reviewMode || serverStatus?.reviewMode || 'batch';
    const hookConnected = Boolean(serverStatus?.hookLease?.connected);

    if (!hasPendingContent(batch)) {
      const statusHint = serverStatus
        ? `Review mode: \`${reviewMode}\` • Latest cursor: \`${serverStatus.latestCursor ?? 0}\` • Connected tabs: \`${serverStatus.connectedClients ?? 0}\`. Call \`lux_wait_for_feedback\` with \`afterCursor: ${serverStatus.latestCursor ?? 0}\` to listen for incoming browser feedback.`
        : 'Make sure lux is running in the right workspace directory or pass workspaceDir.';

      return {
        content: [
          {
            type: 'text' as const,
            text: `No pending visual edits or comments found. ${statusHint}${updateNotice}`,
          },
        ],
      };
    }

    return formatPendingReviewContent(batch, {
      reviewMode,
      hookConnected,
      latestCursor: serverStatus?.latestCursor,
      includeRawJson: args?.includeRawJson,
      updateNotice,
    });
  };

  server.tool(
    'lux_get_pending_review',
    'Get active pinned comments, sectioned voice walkthroughs, component variant decisions, and visual CSS/DOM edits from the browser overlay.',
    reviewParams,
    READ_ONLY_ANNOTATIONS,
    getPendingReviewHandler
  );

  server.tool(
    'lux_get_comments',
    'Alias for lux_get_pending_review: Get active pinned comments and visual edits.',
    reviewParams,
    READ_ONLY_ANNOTATIONS,
    getPendingReviewHandler
  );

  server.tool(
    'lux_wait_for_feedback',
    'Long-poll the running lux server over MCP until the user submits new edits, pinned comments, voice notes, or a variant decision (or until waitMs expires).',
    {
      afterCursor: z
        .number()
        .int()
        .optional()
        .describe('Cursor from the previous review read so only newer browser feedback wakes this call.'),
      waitMs: z
        .number()
        .int()
        .min(100)
        .max(60000)
        .default(25000)
        .describe('How long to wait in milliseconds for incoming feedback (default: 25000ms, max: 60000ms).'),
      claim: z
        .boolean()
        .default(true)
        .describe('Whether to mark returned pending feedback as in_progress (default: true).'),
      waitForClient: z
        .boolean()
        .optional()
        .default(false)
        .describe('When true, wait until a browser tab connects to the lux server instead of waiting for feedback.'),
      includeRawJson: z
        .boolean()
        .default(false)
        .describe('Whether to append full raw JSON payload beneath the markdown summary.'),
      workspaceDir: z.string().optional().describe('Absolute path to project workspace directory'),
      serverUrl: z.string().optional().describe('URL of running lux server'),
    },
    READ_ONLY_ANNOTATIONS,
    async ({ afterCursor, waitMs = 25000, claim = true, waitForClient = false, includeRawJson = false, workspaceDir, serverUrl }) => {
      const targetUrl = bridge.resolveTargetServerUrl({ workspaceDir, serverUrl });

      if (waitForClient) {
        if (!targetUrl) {
          return {
            isError: true,
            content: [
              {
                type: 'text' as const,
                text: 'No running lux review server found to wait on. Start `lux` or pass `serverUrl` / `workspaceDir`.',
              },
            ],
          };
        }
        const status = await fetchServerStatus(targetUrl, { waitForClientMs: waitMs });
        if (!status) {
          return {
            isError: true,
            content: [
              {
                type: 'text' as const,
                text: 'No running lux review server found to wait on. Start `lux` or pass `serverUrl` / `workspaceDir`.',
              },
            ],
          };
        }
        const mode = status.reviewMode || 'batch';
        const cursor = status.latestCursor ?? 0;
        const clients = status.connectedClients ?? 0;
        return {
          content: [
            {
              type: 'text' as const,
              text:
                clients > 0
                  ? `Browser tab connected (${clients} tab(s)). Review mode: \`${mode}\` • Latest cursor: \`${cursor}\`.`
                  : `No browser tab connected within ${waitMs}ms. Review mode: \`${mode}\` • Latest cursor: \`${cursor}\`.`,
            },
          ],
        };
      }

      const batch = await bridge.resolvePendingBatch({
        workspaceDir,
        serverUrl,
        afterCursor,
        waitForFeedbackMs: waitMs,
        claim,
      });

      const serverStatus = targetUrl ? await fetchServerStatus(targetUrl) : null;
      const reviewMode = batch?.reviewMode || serverStatus?.reviewMode || 'batch';
      const hookConnected = Boolean(serverStatus?.hookLease?.connected);

      if (hasPendingContent(batch)) {
        return formatPendingReviewContent(batch, {
          reviewMode,
          hookConnected,
          latestCursor: serverStatus?.latestCursor,
          includeRawJson,
        });
      }

      if (!serverStatus) {
        return {
          isError: true,
          content: [
            {
              type: 'text' as const,
              text: 'No running lux review server found to wait on. Start `lux` or pass `serverUrl` / `workspaceDir`.',
            },
          ],
        };
      }

      const endedMsg = serverStatus.hookLease?.endedByUser
        ? ' User ended live review session.'
        : '';

      return {
        content: [
          {
            type: 'text' as const,
            text: `No new visual feedback received within ${waitMs}ms.${endedMsg} Review mode: \`${reviewMode}\` • Latest cursor: \`${serverStatus.latestCursor ?? 0}\` • Connected tabs: \`${serverStatus.connectedClients ?? 0}\`.`,
          },
        ],
      };
    }
  );

  const getSessionHandler = async ({
    sessionId,
    workspaceDir,
    serverUrl,
    includeRawJson = true,
  }: {
    sessionId: string;
    workspaceDir?: string;
    serverUrl?: string;
    includeRawJson?: boolean;
  }) => {
    const store = bridge.resolveEventStore(workspaceDir);
    let session: VisualEditBatch | SessionSummary | undefined = store.getSession(sessionId);

    if (!session && (serverUrl || !workspaceDir)) {
      const targetUrl = bridge.resolveTargetServerUrl({ workspaceDir, serverUrl });
      const liveSessions = targetUrl ? await fetchSessionsFromRunningServer(targetUrl) : null;
      if (liveSessions) {
        session = liveSessions.find((s) => s.id === sessionId);
      }
    }

    if (!session) {
      return {
        isError: true,
        content: [{ type: 'text' as const, text: `Session with ID "${sessionId}" not found.` }],
      };
    }

    if (!('mutations' in session)) {
      return {
        content: [
          {
            type: 'text' as const,
            text: `### Session: ${session.id}\n\nSummary from live server:\n\`\`\`json\n${JSON.stringify(session, null, 2)}\n\`\`\``,
          },
        ],
      };
    }

    const { imageItems, sanitizedBatch: sanitizedSession } = extractBatchImagesAndSanitize(session);
    const formattedSummary = formatBatchSummary(session);
    const rawPayloadSection = includeRawJson
      ? `\n\n### Raw payload:\n\`\`\`json\n${JSON.stringify(sanitizedSession, null, 2)}\n\`\`\``
      : '';

    return {
      content: [
        ...imageItems,
        {
          type: 'text' as const,
          text: `### Session: ${session.id}\n\n${formattedSummary}${rawPayloadSection}`,
        },
      ],
    };
  };

  server.tool(
    'lux_get_session',
    'Get visual edit batch details by session ID.',
    {
      sessionId: z.string().describe('The ID of the session to retrieve'),
      workspaceDir: z.string().optional().describe('Absolute path to project workspace directory'),
      serverUrl: z.string().optional().describe('URL of running lux server'),
      includeRawJson: z
        .boolean()
        .optional()
        .default(true)
        .describe('Whether to append sanitized raw JSON batch payload (screenshots redacted) beneath the markdown summary. Defaults to true.'),
    },
    READ_ONLY_ANNOTATIONS,
    getSessionHandler
  );

  const listSessionsHandler = async ({
    status,
    workspaceDir,
    serverUrl,
  }: {
    status?: string;
    workspaceDir?: string;
    serverUrl?: string;
  }) => {
    const store = bridge.resolveEventStore(workspaceDir);
    let allSessions: SessionSummary[] = store.listSessions();

    if (allSessions.length === 0 && (serverUrl || !workspaceDir)) {
      const targetUrl = bridge.resolveTargetServerUrl({ workspaceDir, serverUrl });
      const liveSessions = targetUrl ? await fetchSessionsFromRunningServer(targetUrl) : null;
      if (liveSessions && liveSessions.length > 0) {
        allSessions = liveSessions;
      }
    }

    const filtered = allSessions.filter((s) => {
      if (!status || status === 'all') return true;
      return s.status === status;
    });

    return {
      content: [
        {
          type: 'text' as const,
          text: JSON.stringify(filtered, null, 2),
        },
      ],
    };
  };

  server.tool(
    'lux_list_sessions',
    'List recorded visual edit and comment sessions.',
    {
      status: z
        .enum(['draft', 'submitted', 'in_progress', 'implemented', 'resolved', 'all'])
        .optional()
        .describe('Filter sessions by status'),
      workspaceDir: z.string().optional().describe('Absolute path to project workspace directory'),
      serverUrl: z.string().optional().describe('URL of running lux server'),
    },
    READ_ONLY_ANNOTATIONS,
    listSessionsHandler
  );

  const resolveReviewParams = {
    sessionId: z
      .string()
      .optional()
      .describe('Session ID to resolve. Defaults to the latest active review session if omitted.'),
    status: z
      .enum(['implemented', 'resolved'])
      .default('implemented')
      .describe('Status to mark the session with (default: implemented)'),
    reply: z
      .string()
      .optional()
      .describe('Optional closing message or summary of applied code changes to record in the session'),
    expectedHash: z
      .string()
      .optional()
      .describe('Optional revisionHash from lux_get_pending_review to verify no newer edits arrived while you were working'),
    modifiedSelectors: z
      .array(z.string())
      .optional()
      .describe('Optional list of CSS selectors modified by your code changes to highlight with a Green Verification Halo in the browser'),
    workspaceDir: z.string().optional().describe('Absolute path to project workspace directory'),
    serverUrl: z.string().optional().describe('URL of running lux server'),
  };

  const resolveReviewHandler = async ({
    sessionId,
    status = 'implemented',
    reply,
    expectedHash,
    modifiedSelectors,
    workspaceDir,
    serverUrl,
  }: {
    sessionId?: string;
    status?: 'implemented' | 'resolved';
    reply?: string;
    expectedHash?: string;
    modifiedSelectors?: string[];
    workspaceDir?: string;
    serverUrl?: string;
  }) => {
    let targetId = sessionId;

    if (!targetId) {
      const pending = await bridge.resolvePendingBatch({ workspaceDir, serverUrl, claim: false });
      if (pending) {
        targetId = pending.id;
      }
    }

    if (!targetId) {
      if (modifiedSelectors && modifiedSelectors.length > 0) {
        const targetUrl = bridge.resolveTargetServerUrl({ workspaceDir, serverUrl });
        if (targetUrl) {
          try {
            const res = await fetch(`${targetUrl}${API_ROUTES.STATUS}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'resolve',
                status,
                reply,
                modifiedSelectors,
              }),
              signal: AbortSignal.timeout(800),
            });
            if (res.ok) {
              return {
                content: [
                  {
                    type: 'text' as const,
                    text: `Triggered verification halo for [${modifiedSelectors.join(', ')}]${reply ? ` (${reply})` : ''}.`,
                  },
                ],
              };
            }
          } catch {
            // Fall through to standard message if live server is unreachable.
          }
        }
      }
      return {
        content: [
          {
            type: 'text' as const,
            text: 'No active review session found to resolve. Pass a specific sessionId or start a review session first.',
          },
        ],
      };
    }

    const result = await resolveSessionOnServerOrStore({
      bridge,
      sessionId: targetId,
      status,
      reply,
      expectedHash,
      modifiedSelectors,
      workspaceDir,
      serverUrl,
    });

    if (!result.ok) {
      return {
        isError: true,
        content: [{ type: 'text' as const, text: result.errorText }],
      };
    }

    return {
      content: [
        {
          type: 'text' as const,
          text: result.updated
            ? `Review session "${targetId}" marked as ${status}.${reply ? ` Reply recorded: "${reply}"` : ''}`
            : `Session "${targetId}" not found on disk, but live review server was notified.`,
        },
      ],
    };
  };

  server.tool(
    'lux_resolve_review',
    'Mark a visual review session as implemented or resolved, optionally checking expectedHash and highlighting modified elements with a Green Halo in the browser.',
    resolveReviewParams,
    WRITE_IDEMPOTENT_ANNOTATIONS,
    resolveReviewHandler
  );

  server.tool(
    'lux_add_comment',
    'Proactively place an agent-initiated comment pin on a DOM element in the browser to explain, guide, or ask a question.',
    {
      targetSelector: z
        .string()
        .min(1)
        .describe('CSS selector of the target DOM element to anchor the pin to (e.g. "#node-lux" or ".hero-card")'),
      message: z
        .string()
        .min(1)
        .describe('Markdown message to display on the pin'),
      open: z
        .boolean()
        .optional()
        .default(false)
        .describe('Whether to pop open the pin thread popover in the browser automatically'),
      agentId: z.string().optional().describe('Optional author name displayed on the pin (default: LUX Agent)'),
      pathname: z.string().optional().describe('Optional route pathname (default: "/")'),
      workspaceDir: z.string().optional().describe('Absolute path to project workspace directory'),
      serverUrl: z.string().optional().describe('URL of running lux server'),
    },
    WRITE_IDEMPOTENT_ANNOTATIONS,
    async ({ targetSelector, message, open = false, agentId, pathname, workspaceDir, serverUrl }) => {
      const store = bridge.resolveEventStore(workspaceDir);
      const targetUrl = bridge.resolveTargetServerUrl({ workspaceDir, serverUrl });

      if (targetUrl) {
        try {
          const res = await fetch(`${targetUrl}${API_ROUTES.COMMENTS}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'create',
              targetSelector,
              message,
              open,
              agentId,
              pathname,
            }),
            signal: AbortSignal.timeout(800),
          });
          if (res.status === 400) {
            const errData = (await res.json().catch(() => ({}))) as { error?: string };
            return {
              isError: true,
              content: [
                {
                  type: 'text' as const,
                  text: errData?.error || `Failed to create agent pin on "${targetSelector}".`,
                },
              ],
            };
          }
          if (res.ok) {
            const data = (await res.json().catch(() => ({}))) as { annotation?: { id?: string } };
            return {
              content: [
                {
                  type: 'text' as const,
                  text: `Created agent comment pin "${data.annotation?.id || 'unknown'}" on \`${targetSelector}\`.`,
                },
              ],
            };
          }
        } catch {
          // Live server unreachable; fall back to local EventStore update below.
        }
      }

      const localResult = store.createAgentComment({
        targetSelector,
        message,
        agentId,
        pathname,
        open,
      });
      if (!localResult.ok || !localResult.annotation) {
        return {
          isError: true,
          content: [
            {
              type: 'text' as const,
              text: localResult.error || `Failed to create agent pin on "${targetSelector}".`,
            },
          ],
        };
      }

      return {
        content: [
          {
            type: 'text' as const,
            text: `Created agent comment pin "${localResult.annotation.id}" on \`${targetSelector}\`.`,
          },
        ],
      };
    }
  );

  server.tool(
    'lux_reply_to_comment',
    'Reply directly to a pinned comment with an answer or clarification. The Q&A thread stays attached to the pin until the user resolves it.',
    {
      annotationId: z
        .string()
        .min(1)
        .describe('Comment pin ID (listed as `id: ...` in the batch summary) to attach the reply to'),
      message: z
        .string()
        .min(1)
        .describe('Your answer or follow-up reply to attach to the comment pin'),
      open: z
        .boolean()
        .optional()
        .default(false)
        .describe('Whether to pop open the pin thread popover in the browser automatically'),
      sessionId: z.string().optional().describe('Optional session ID containing the comment pin'),
      agentId: z.string().optional().describe('Optional author name displayed on the reply (default: LUX Agent)'),
      workspaceDir: z.string().optional().describe('Absolute path to project workspace directory'),
      serverUrl: z.string().optional().describe('URL of running lux server'),
    },
    WRITE_IDEMPOTENT_ANNOTATIONS,
    async ({ annotationId, message, open = false, sessionId, agentId, workspaceDir, serverUrl }) => {
      const store = bridge.resolveEventStore(workspaceDir);
      const targetUrl = bridge.resolveTargetServerUrl({ workspaceDir, serverUrl });

      if (targetUrl) {
        try {
          const res = await fetch(`${targetUrl}${API_ROUTES.COMMENTS}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'reply',
              annotationId,
              message,
              open,
              sessionId,
              agentId,
            }),
            signal: AbortSignal.timeout(800),
          });
          if (res.status === 404 || res.status === 400) {
            const errData = (await res.json().catch(() => ({}))) as { error?: string };
            return {
              isError: true,
              content: [
                {
                  type: 'text' as const,
                  text: errData?.error || `Failed to reply to comment "${annotationId}".`,
                },
              ],
            };
          }
          if (res.ok) {
            const data = (await res.json().catch(() => ({}))) as { sessionRemainingPending?: boolean };
            const remainderNote = data.sessionRemainingPending
              ? ' Other edits or comments in this session are still pending — finish those and call `lux_resolve_review` when done.'
              : ' No remaining pending items in this session; the pin stays open in the browser until the user resolves it.';
            return {
              content: [
                {
                  type: 'text' as const,
                  text: `Attached reply to comment pin "${annotationId}".${remainderNote}`,
                },
              ],
            };
          }
        } catch {
          // Live server unreachable; fall back to local EventStore update below.
        }
      }

      const localResult = store.replyToComment({ annotationId, message, agentId, sessionId, open });
      if (!localResult.ok) {
        return {
          isError: true,
          content: [
            {
              type: 'text' as const,
              text: localResult.error || `Comment annotation "${annotationId}" not found.`,
            },
          ],
        };
      }

      const remainderNote = localResult.sessionRemainingPending
        ? ' Other edits or comments in this session are still pending — finish those and call `lux_resolve_review` when done.'
        : ' No remaining pending items in this session; the pin stays open until the user resolves it.';

      return {
        content: [
          {
            type: 'text' as const,
            text: `Attached reply to comment pin "${annotationId}".${remainderNote}`,
          },
        ],
      };
    }
  );

  server.tool(
    'lux_resolve_comment',
    'Close and remove a comment pin thread by annotation ID.',
    {
      annotationId: z
        .string()
        .min(1)
        .describe('Comment pin ID to close and remove from the overlay'),
      sessionId: z.string().optional().describe('Optional session ID containing the comment pin'),
      workspaceDir: z.string().optional().describe('Absolute path to project workspace directory'),
      serverUrl: z.string().optional().describe('URL of running lux server'),
    },
    WRITE_IDEMPOTENT_ANNOTATIONS,
    async ({ annotationId, sessionId, workspaceDir, serverUrl }) => {
      const store = bridge.resolveEventStore(workspaceDir);
      const targetUrl = bridge.resolveTargetServerUrl({ workspaceDir, serverUrl });

      if (targetUrl) {
        try {
          const res = await fetch(`${targetUrl}${API_ROUTES.COMMENTS}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'resolve',
              annotationId,
              sessionId,
            }),
            signal: AbortSignal.timeout(800),
          });
          if (res.ok) {
            const data = (await res.json().catch(() => ({}))) as { success?: boolean };
            return {
              content: [
                {
                  type: 'text' as const,
                  text: data.success
                    ? `Resolved comment pin "${annotationId}".`
                    : `Comment pin "${annotationId}" was already resolved or not found.`,
                },
              ],
            };
          }
        } catch {
          // Live server unreachable; fall back to local EventStore update below.
        }
      }

      const resolved = store.resolveCommentThread(annotationId, sessionId);
      return {
        content: [
          {
            type: 'text' as const,
            text: resolved
              ? `Resolved comment pin "${annotationId}".`
              : `Comment pin "${annotationId}" was already resolved or not found.`,
          },
        ],
      };
    }
  );

  server.tool(
    'lux_mark_resolved',
    'Alias for lux_resolve_review: Mark a visual review session as implemented or resolved.',
    resolveReviewParams,
    WRITE_IDEMPOTENT_ANNOTATIONS,
    resolveReviewHandler
  );
}
