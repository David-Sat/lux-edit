import {
  AgentReply,
  CommentAnnotation,
  CommentThreadMessage,
  MutationRecord,
  SessionStatus,
  VisualEditBatch,
  VoiceReviewWalkthrough,
  VoiceTargetPin,
  API_ROUTES,
  DockPosition,
  ReviewMode,
  HookLeaseStatus,
  ElementVariantSet,
  VariantDecision,
  VerificationTarget,
  getLatestAgentActivityId,
  hasAgentReply,
  isAnnotationAwaitingAgent,
} from '@visual-edit/core';
import { VoiceRecorder } from './voice-recorder.js';
import { getRouteFromLocation, normalizeRoute } from './route-utils.js';
import { DomMutationManager, ElementSnapshot } from './dom-mutations.js';
import {
  DEFAULT_LIQUID_GLASS_TUNING,
  GlassMaterialMode,
  LiquidGlassTuning,
} from './liquid-glass.js';
import {
  DEFAULT_OVERLAY_HOTKEYS,
  OverlayHotkeyAction,
  OverlayHotkeys,
  normalizeHotkey,
} from './hotkeys.js';
import { VariantManager } from './variant-manager.js';
import { VoiceReviewManager } from './voice-review-manager.js';
import { AnnotationManager } from './annotation-manager.js';
import { buildBatchSnapshot } from './batch-builder.js';
import {
  clearHotkeys,
  clearPersistedDraft,
  clearVerificationTargets,
  consumeVerificationTargets,
  loadPersistedState,
  persistVerificationTargets,
  saveDismissedUpdateVersion,
  saveDockPosition,
  saveHotkeys,
  savePersistedDraft,
  savePersistedThreads,
  saveReviewMode,
} from './storage.js';
import { StatusChangePayload, WsSyncClient } from './ws-sync.js';

export type { DockPosition, ElementSnapshot };

interface LuxGlobalWindow extends Window {
  __LUX_VERSION__?: string;
  __LUX_APP_ID__?: string;
  __LUX_DEFAULT_REVIEW_MODE__?: ReviewMode;
}

function getLuxWindow(): LuxGlobalWindow | undefined {
  return typeof window !== 'undefined' ? (window as LuxGlobalWindow) : undefined;
}

// Derive prefix dynamically from script loading URL for reverse proxies
const BASE_PATH_PREFIX = (() => {
  try {
    const pathname = new URL(import.meta.url).pathname;
    if (pathname.endsWith(API_ROUTES.OVERLAY_JS)) {
      return pathname.slice(0, -API_ROUTES.OVERLAY_JS.length);
    }
    return '';
  } catch {
    return '';
  }
})();

export type ActiveTool = 'none' | 'edit' | 'comment' | 'voice';

export class OverlayStateManager {
  private static instance?: OverlayStateManager;
  private static resizeHandler: (() => void) | null = null;
  private static workbenchMode = false;

  public static setWorkbenchMode(enabled: boolean): void {
    OverlayStateManager.workbenchMode = enabled;
  }

  public static isWorkbenchMode(): boolean {
    return OverlayStateManager.workbenchMode;
  }

  public activeTool: ActiveTool = 'none';
  public isDockMenuOpen = false;
  public isDrawerOpen = false;
  public isThreadPanelOpen = false;
  public activeThreadId: string | null = null;
  public openPinThreadId: string | null = null;
  private autoOpenedPinIds = new Set<string>();
  public isShortcutsPanelOpen = false;
  public glassMode: GlassMaterialMode = 'svg-refract';
  public glassTuning: LiquidGlassTuning = { ...DEFAULT_LIQUID_GLASS_TUNING };
  public hotkeys: OverlayHotkeys = { ...DEFAULT_OVERLAY_HOTKEYS };
  public dockPosition: DockPosition = {
    side: 'right',
    verticalAnchor: 'bottom',
    offsetY: 24,
  };

  public activeElement: HTMLElement | null = null;
  public hoveredElement: HTMLElement | null = null;
  public commentTargetElement: HTMLElement | null = null;
  public commentTargetElements: HTMLElement[] = [];
  public commentTargetSelectedText?: string;
  public commentTargetBounds?: { x: number; y: number; width: number; height: number };
  public commentDraftText: string = '';
  public pendingPageReload: boolean = false;
  public commentPendingScreenshot?: string;

  public userPrompt = '';
  public sessionId = `session_${Date.now().toString(36)}`;
  public sessionStatus: SessionStatus = 'draft';
  public reviewMode: ReviewMode = 'batch';
  public hookLease: HookLeaseStatus = {
    connected: false,
    agentState: 'idle',
    seenCursor: 0,
    latestCursor: 0,
  };
  private _variantSets: ElementVariantSet[] = [];
  public get variantSets(): ElementVariantSet[] {
    return this._variantSets;
  }
  public set variantSets(next: ElementVariantSet[]) {
    this._variantSets = next;
    this.reconcileVariantOpenState();
  }
  public openVariantSetId: string | null = null;
  public variantDecisions: VariantDecision[] = [];
  public activeVariantPreview = new Map<string, string | null>();
  public verificationTargets: VerificationTarget[] = [];

  public mutations: MutationRecord[] = [];
  public annotations: CommentAnnotation[] = [];
  public voiceReviews: VoiceReviewWalkthrough[] = [];
  public activeVoicePins: VoiceTargetPin[] = [];
  public agentReplies: AgentReply[] = [];

  public version: string = getLuxWindow()?.__LUX_VERSION__ || '0.15.1';
  public currentPathname: string = getRouteFromLocation();
  public updateInfo: {
    updateAvailable: boolean;
    currentVersion: string;
    latestVersion: string;
    changelogUrl: string;
  } | null = null;
  public dismissedUpdateVersion: string | null = null;

  private domMutations = new DomMutationManager();
  private variantManager: VariantManager;
  private voiceReviewManager: VoiceReviewManager;
  private annotationManager: AnnotationManager;
  private wsSync: WsSyncClient;
  private get ws(): WebSocket | null {
    return this.wsSync.getWebSocket();
  }
  private listeners = new Set<() => void>();
  private liveMutationTimer: ReturnType<typeof setTimeout> | null = null;
  private verificationTimer: ReturnType<typeof setTimeout> | null = null;

  private constructor() {
    this.wsSync = new WsSyncClient(BASE_PATH_PREFIX, {
      getReviewMode: () => this.reviewMode,
      onStatusChange: (payload) => this.handleServerStatusChange(payload),
      onAgentReply: (reply) => {
        this.agentReplies.push(reply);
        this.notify();
      },
      onAgentStatus: (lease) => {
        this.hookLease = lease;
        this.notify();
      },
      onSetReviewMode: (mode) => {
        this.reviewMode = mode;
        if (mode === 'batch') {
          this.sessionStatus = 'draft';
        }
        saveReviewMode(this.reviewMode);
        this.notify();
      },
      onSyncVariants: (list) => {
        this.variantSets = list.filter((s) => s.status === 'pending');
        this.notify();
      },
      onProposeVariants: (incoming) => {
        const idx = this._variantSets.findIndex((s) => s.id === incoming.id);
        if (idx !== -1) {
          this._variantSets[idx] = incoming;
        } else {
          this._variantSets.push(incoming);
        }
        this.reconcileVariantOpenState();
        this.notify();
      },
      onSupersedeVariants: (incoming) => {
        const idx = this._variantSets.findIndex((s) => s.id === incoming.id);
        if (idx !== -1) {
          this._variantSets[idx] = incoming;
        }
        if (this.activeVariantPreview.has(incoming.id)) {
          this.previewVariant(incoming.id, null);
        }
        this.reconcileVariantOpenState();
        this.notify();
      },
      onSyncThreads: (threads) => this.handleSyncThreads(threads),
      onCommentReply: (payload) => this.handleCommentReply(payload),
      onCommentResolved: (payload) => this.handleCommentResolved(payload.annotationId),
      onReloadPage: (payload) => {
        if (Array.isArray(payload?.verificationTargets) && payload.verificationTargets.length > 0) {
          persistVerificationTargets(payload.verificationTargets);
        }
        clearPersistedDraft();

        if (this.isComposingComment()) {
          this.pendingPageReload = true;
          this.notify();
        } else if (typeof window !== 'undefined') {
          window.location.reload();
        }
      },
    });

    this.variantManager = new VariantManager({
      getSessionId: () => this.sessionId,
      getVariantSets: () => this.variantSets,
      setVariantSets: (sets) => {
        this.variantSets = sets;
      },
      getVariantDecisions: () => this.variantDecisions,
      setVariantDecisions: (decisions) => {
        this.variantDecisions = decisions;
      },
      getActiveVariantPreview: () => this.activeVariantPreview,
      getReviewMode: () => this.reviewMode,
      getWebSocket: () => this.wsSync.getWebSocket(),
      submitBatch: () => this.submitBatch(),
      autoSync: () => this.autoSync(),
      notify: () => this.notify(),
      basePathPrefix: BASE_PATH_PREFIX,
    });
    this.voiceReviewManager = new VoiceReviewManager({
      getCurrentPathname: () => this.getCurrentPathname(),
      getReviewMode: () => this.reviewMode,
      getAnnotations: () => this.annotations,
      setAnnotations: (next) => {
        this.annotations = next;
      },
      getVoiceReviews: () => this.voiceReviews,
      setVoiceReviews: (next) => {
        this.voiceReviews = next;
      },
      getActiveVoicePins: () => this.activeVoicePins,
      setActiveVoicePins: (pins) => {
        this.activeVoicePins = pins;
      },
      getIsStoppingVoice: () => this.isStoppingVoice,
      setIsStoppingVoice: (val) => {
        this.isStoppingVoice = val;
      },
      onStartVoiceMode: () => {
        this.activeTool = 'voice';
        this.activeVoicePins = [];
        this.hoveredElement = null;
        this.setActiveElement(null);
        this.commentTargetElement = null;
        this.commentTargetElements = [];
      },
      clearToolToNone: () => {
        this.activeTool = 'none';
      },
      setSessionStatus: (status) => {
        this.sessionStatus = status;
      },
      setDrawerOpen: (open) => {
        this.isDrawerOpen = open;
      },
      submitBatch: () => this.submitBatch(),
      scheduleAutoSync: () => this.scheduleAutoSync(),
      notify: () => this.notify(),
    });
    this.annotationManager = new AnnotationManager({
      isWorkbenchMode: () => OverlayStateManager.workbenchMode,
      getCurrentPathname: () => this.getCurrentPathname(),
      getPageMetadata: () => this.getPageMetadata(),
      getReviewMode: () => this.reviewMode,
      isCommentToolActive: () => this.activeTool === 'comment',
      clearToolToNone: () => {
        this.activeTool = 'none';
      },
      setSessionStatus: (status) => {
        this.sessionStatus = status;
      },
      setDrawerOpen: (open) => {
        this.isDrawerOpen = open;
      },
      getAnnotations: () => this.annotations,
      setAnnotations: (next) => {
        this.annotations = next;
      },
      getVoiceReviews: () => this.voiceReviews,
      setVoiceReviews: (next) => {
        this.voiceReviews = next;
      },
      setActiveVoicePins: (pins) => {
        this.activeVoicePins = pins;
      },
      getCommentDraftText: () => this.commentDraftText,
      setCommentDraftTextField: (text) => {
        this.commentDraftText = text;
      },
      getCommentTargetElement: () => this.commentTargetElement,
      setCommentTargetElement: (el) => {
        this.commentTargetElement = el;
      },
      getCommentTargetElements: () => this.commentTargetElements,
      setCommentTargetElements: (els) => {
        this.commentTargetElements = els;
      },
      getCommentTargetSelectedText: () => this.commentTargetSelectedText,
      setCommentTargetSelectedText: (val) => {
        this.commentTargetSelectedText = val;
      },
      getCommentTargetBounds: () => this.commentTargetBounds,
      setCommentTargetBounds: (bounds) => {
        this.commentTargetBounds = bounds;
      },
      getCommentPendingScreenshot: () => this.commentPendingScreenshot,
      setCommentPendingScreenshot: (screenshot) => {
        this.commentPendingScreenshot = screenshot;
      },
      getPendingPageReload: () => this.pendingPageReload,
      setPendingPageReload: (val) => {
        this.pendingPageReload = val;
      },
      submitBatch: () => this.submitBatch(),
      notify: () => this.notify(),
    });
    if (!OverlayStateManager.workbenchMode) {
      this.loadFromStorage();
      this.restoreVerificationTargets();
      this.wsSync.connect();
      this.fetchVersionInfo();
    }
    if (typeof window !== 'undefined') {
      if (OverlayStateManager.resizeHandler) {
        window.removeEventListener('resize', OverlayStateManager.resizeHandler);
      }
      const resizeHandler = () => OverlayStateManager.instance?.clampDockPosition();
      OverlayStateManager.resizeHandler = resizeHandler;
      window.addEventListener('resize', resizeHandler);
    }
  }

  private handleServerStatusChange(payload: StatusChangePayload): void {
    const prevStatus = this.sessionStatus;
    const hasTargets = Array.isArray(payload.verificationTargets) && payload.verificationTargets.length > 0;
    const hasReplies = Boolean(payload.replies && payload.replies.length > 0);
    if (payload.standalone) {
      if (hasTargets) {
        persistVerificationTargets(payload.verificationTargets!);
        this.triggerVerificationHalo(payload.verificationTargets!, 6000);
      }
      if (payload.replies) {
        this.agentReplies = payload.replies;
      }
      if (hasTargets || hasReplies) {
        this.notify({ skipSync: true });
      }
      return;
    }
    this.sessionStatus = payload.status;
    if (hasTargets) {
      const isFetched = payload.status === 'in_progress';
      const targets = isFetched
        ? payload.verificationTargets!.map((t) => ({ ...t, variant: 'fetched' as const, label: undefined }))
        : payload.verificationTargets!;
      if (!isFetched) {
        persistVerificationTargets(targets);
      }
      this.triggerVerificationHalo(targets, isFetched ? 2200 : 6000);
    }
    if (payload.status === 'implemented' || payload.status === 'resolved') {
      this.mutations = [];
      this.annotations = this.annotations.filter((a) => hasAgentReply(a));
      this.voiceReviews = [];
      this.activeVoicePins = [];
      this.variantDecisions = [];
      const pendingSets = this.variantSets.filter((s) => s.status === 'pending');
      const pendingSetIds = new Set(pendingSets.map((s) => s.id));
      this.variantSets = pendingSets;
      for (const id of this.activeVariantPreview.keys()) {
        if (!pendingSetIds.has(id)) {
          this.activeVariantPreview.delete(id);
        }
      }
      this.variantManager.clearOriginalSnapshots(pendingSetIds);
      this.userPrompt = '';
      this.activeElement = null;
      this.domMutations.clear();
      this.sessionId = `session_${Date.now().toString(36)}`;
      this.sessionStatus = 'draft';
      this.lastSyncedDigest = null;
      if (this.syncTimer) {
        clearTimeout(this.syncTimer);
        this.syncTimer = null;
      }
      clearPersistedDraft();
    } else {
      this.lastSyncedDigest = this.computeSyncDigest(this.getBatch());
    }
    if (payload.replies) {
      this.agentReplies = payload.replies;
    }
    if (prevStatus === this.sessionStatus && !hasTargets && !hasReplies) {
      return;
    }
    this.notify({ skipSync: true });
  }

  private hasPendingFeedback(): boolean {
    return (
      this.mutations.length > 0 ||
      this.getPendingAnnotations().length > 0 ||
      this.voiceReviews.length > 0 ||
      this.variantDecisions.length > 0 ||
      this.userPrompt.trim().length > 0
    );
  }

  public getPendingAnnotations(): CommentAnnotation[] {
    return this.annotations.filter((a) => isAnnotationAwaitingAgent(a));
  }

  public getActiveThreads(): CommentAnnotation[] {
    return this.annotations.filter((a) => hasAgentReply(a));
  }

  public getUnreadThreadCount(): number {
    return this.annotations.filter((a) => hasAgentReply(a) && a.hasUnreadReply).length;
  }

  private handleSyncThreads(serverThreads: CommentAnnotation[]): void {
    const existingById = new Map(this.annotations.map((a) => [a.id, a]));
    const serverById = new Map(serverThreads.filter((t) => t?.id).map((t) => [t.id, t]));
    const merged: CommentAnnotation[] = [];
    const handledIds = new Set<string>();

    for (const local of this.annotations) {
      const server = serverById.get(local.id);
      if (server) {
        handledIds.add(local.id);
        merged.push(this.mergeSyncedThread(local, server));
      } else if (!hasAgentReply(local) || isAnnotationAwaitingAgent(local)) {
        handledIds.add(local.id);
        merged.push(local);
      }
    }

    for (const server of serverThreads) {
      if (!server?.id || handledIds.has(server.id)) continue;
      const local = existingById.get(server.id);
      merged.push(this.mergeSyncedThread(local, server));
    }

    this.annotations = merged;
    if (this.openPinThreadId && !merged.some((a) => a.id === this.openPinThreadId)) {
      this.openPinThreadId = null;
    }
    if (!this.openPinThreadId && !this.isThreadPanelOpen) {
      const autoOpenCandidate = merged.find(
        (a) => a.autoOpen && a.hasUnreadReply && !this.autoOpenedPinIds.has(a.id)
      );
      if (autoOpenCandidate) {
        this.openPinThreadId = autoOpenCandidate.id;
        this.autoOpenedPinIds.add(autoOpenCandidate.id);
        this.annotations = this.annotations.map((a) =>
          a.id === autoOpenCandidate.id ? { ...a, hasUnreadReply: false } : a
        );
      }
    }
    if (this.activeThreadId && !merged.some((a) => a.id === this.activeThreadId && hasAgentReply(a))) {
      const remaining = this.getActiveThreads();
      this.activeThreadId = remaining.length === 1 ? remaining[0].id : null;
      if (remaining.length === 0) {
        this.isThreadPanelOpen = false;
      }
    }
    this.notify({ skipSync: true });
  }

  private mergeSyncedThread(
    local: CommentAnnotation | undefined,
    server: CommentAnnotation
  ): CommentAnnotation {
    const serverMsgs = server.thread || [];
    const seenIds = new Set(serverMsgs.map((m) => m.id));
    const unsentLocalMsgs = (local?.thread || []).filter((m) => !seenIds.has(m.id));
    const combinedThread = [...serverMsgs, ...unsentLocalMsgs];
    const localLatestAgentId = getLatestAgentActivityId(local);
    const serverLatestAgentId = getLatestAgentActivityId(server);
    const isViewing =
      (this.isThreadPanelOpen && this.activeThreadId === server.id) ||
      this.openPinThreadId === server.id;
    const mergedForCheck = { ...server, thread: combinedThread };
    const latestIsAgent = hasAgentReply(mergedForCheck) && !isAnnotationAwaitingAgent(mergedForCheck);

    let hasUnreadReply = false;
    if (latestIsAgent && !isViewing) {
      hasUnreadReply =
        local && localLatestAgentId && localLatestAgentId === serverLatestAgentId
          ? Boolean(local.hasUnreadReply)
          : (server.hasUnreadReply ?? true);
    }

    return {
      ...server,
      thread: combinedThread,
      hasUnreadReply,
    };
  }

  private handleCommentReply(payload: {
    annotation: CommentAnnotation;
    reply?: CommentThreadMessage;
    open?: boolean;
  }): void {
    const incoming = payload.annotation;
    const shouldAutoOpen = Boolean(payload.open) && !this.isThreadPanelOpen;
    if (shouldAutoOpen) {
      this.openPinThreadId = incoming.id;
      this.autoOpenedPinIds.add(incoming.id);
    }
    const isViewing =
      (this.isThreadPanelOpen && this.activeThreadId === incoming.id) ||
      this.openPinThreadId === incoming.id;
    const idx = this.annotations.findIndex((a) => a.id === incoming.id);
    const mergedIncoming = idx !== -1 ? this.mergeSyncedThread(this.annotations[idx], incoming) : incoming;
    const nextAnn: CommentAnnotation = {
      ...mergedIncoming,
      hasUnreadReply: isViewing ? false : true,
    };

    if (idx !== -1) {
      this.annotations = this.annotations.map((a, i) => (i === idx ? nextAnn : a));
    } else {
      this.annotations = [...this.annotations, nextAnn];
    }
    this.notify({ skipSync: true });
  }

  private handleCommentResolved(annotationId: string): void {
    if (!annotationId) return;
    const prevLen = this.annotations.length;
    this.annotations = this.annotations.filter((a) => a.id !== annotationId);
    this.voiceReviews = this.voiceReviews.filter((v) => v.id !== annotationId);
    if (this.openPinThreadId === annotationId) {
      this.openPinThreadId = null;
    }

    const remainingThreads = this.getActiveThreads();
    if (this.activeThreadId === annotationId) {
      this.activeThreadId = remainingThreads.length === 1 ? remainingThreads[0].id : null;
    }
    if (remainingThreads.length === 0) {
      this.isThreadPanelOpen = false;
      this.activeThreadId = null;
    }
    if (prevLen !== this.annotations.length || remainingThreads.length === 0) {
      this.notify({ skipSync: true });
    }
  }

  public setReviewMode(mode: ReviewMode): void {
    this.reviewMode = mode;
    if (mode === 'batch') {
      this.sessionStatus = 'draft';
    }
    if (!OverlayStateManager.workbenchMode) {
      saveReviewMode(mode);
      this.wsSync.send('SET_REVIEW_MODE', { reviewMode: mode, mode });
    }
    if (mode === 'live' && this.hasPendingFeedback()) {
      this.submitBatch();
      return;
    }
    this.notify();
  }

  public endLiveReview(): void {
    if (!OverlayStateManager.workbenchMode) {
      this.wsSync.send('END_LIVE_REVIEW', {});
    }
    this.hookLease = {
      ...this.hookLease,
      connected: false,
      endedByUser: true,
      agentState: 'idle',
    };
    this.notify();
  }

  private reconcileVariantOpenState(): void {
    const active = this._variantSets.filter(
      (s) => s.status === 'pending' || s.status === 'decided'
    );
    if (this.openVariantSetId && !active.some((s) => s.id === this.openVariantSetId)) {
      this.openVariantSetId = null;
    }
  }

  public openVariantSet(setId: string): void {
    const set = this._variantSets.find(
      (s) => s.id === setId && (s.status === 'pending' || s.status === 'decided')
    );
    if (!set) return;
    this.openVariantSetId = setId;
    this.openPinThreadId = null;
    this.notify({ skipSync: true });
  }

  public closeVariantSet(setId?: string): void {
    if (setId && this.openVariantSetId !== setId) return;
    if (this.openVariantSetId === null) return;
    this.openVariantSetId = null;
    this.notify({ skipSync: true });
  }

  public toggleVariantSet(setId: string): void {
    if (this.openVariantSetId === setId) {
      this.closeVariantSet(setId);
    } else {
      this.openVariantSet(setId);
    }
  }

  public previewVariant(setId: string, variantId: string | null): void {
    this.variantManager.previewVariant(setId, variantId);
  }

  public decideVariant(setId: string, variantId: string, userNote?: string): void {
    this.variantManager.decideVariant(setId, variantId, userNote);
  }

  public revertVariantDecision(setId: string): void {
    this.openVariantSetId = setId;
    this.variantManager.revertVariantDecision(setId);
  }

  public deleteVariantDecision(setId: string): void {
    this.variantManager.deleteVariantDecision(setId);
    this.reconcileVariantOpenState();
  }

  public dismissVariantSet(setId: string): void {
    this.variantManager.dismissVariantSet(setId);
    this.reconcileVariantOpenState();
  }

  public triggerVerificationHalo(targets: VerificationTarget[], durationMs: number = 6000): void {
    if (!targets || targets.length === 0) return;
    this.verificationTargets = targets;
    if (this.verificationTimer) clearTimeout(this.verificationTimer);
    this.verificationTimer = setTimeout(() => {
      this.verificationTargets = [];
      clearVerificationTargets();
      this.notify();
    }, durationMs);
    this.notify();
  }

  private restoreVerificationTargets(): void {
    const targets = consumeVerificationTargets();
    if (targets) {
      this.triggerVerificationHalo(targets);
    }
  }

  private scheduleLiveMutationSubmit(): void {
    if (this.reviewMode !== 'live') {
      this.sessionStatus = 'draft';
      return;
    }
    if (this.liveMutationTimer) clearTimeout(this.liveMutationTimer);
    this.liveMutationTimer = setTimeout(() => {
      this.submitBatch();
    }, 800);
  }

  public async fetchVersionInfo(): Promise<void> {
    try {
      if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
      if (typeof window.location !== 'undefined' && window.location.protocol === 'about:') return;
      const url = `${BASE_PATH_PREFIX}${API_ROUTES.VERSION}`;
      const res = await fetch(url).catch(() => null);
      if (res && res.ok) {
        const data = await res.json().catch(() => null);
        if (data && typeof data === 'object') {
          this.updateInfo = data;
          this.notify();
        }
      }
    } catch (err) {
      console.debug('[lux] Failed to fetch version status:', err);
    }
  }

  public isUpdateNoticeVisible(): boolean {
    return Boolean(
      this.updateInfo?.updateAvailable &&
        this.updateInfo.latestVersion &&
        this.dismissedUpdateVersion !== this.updateInfo.latestVersion
    );
  }

  public dismissUpdateNotice(): void {
    const latest = this.updateInfo?.latestVersion;
    if (!latest) return;
    this.dismissedUpdateVersion = latest;
    if (!OverlayStateManager.workbenchMode) {
      saveDismissedUpdateVersion(latest);
    }
    this.notify();
  }

  private loadFromStorage(): void {
    const loaded = loadPersistedState();
    if (loaded.reviewMode) this.reviewMode = loaded.reviewMode;
    const defaultMode = getLuxWindow()?.__LUX_DEFAULT_REVIEW_MODE__;
    if (defaultMode === 'live' || defaultMode === 'batch') {
      this.reviewMode = defaultMode;
    }
    if (loaded.sessionId) this.sessionId = loaded.sessionId;
    if (loaded.sessionStatus) this.sessionStatus = loaded.sessionStatus;
    if (loaded.mutations) this.mutations = loaded.mutations;
    if (loaded.annotations) this.annotations = loaded.annotations;
    if (loaded.threads && loaded.threads.length > 0) {
      const merged = [...this.annotations];
      const byId = new Map(merged.map((a, idx) => [a.id, idx]));
      for (const threadAnn of loaded.threads) {
        const existingIdx = byId.get(threadAnn.id);
        if (existingIdx === undefined) {
          byId.set(threadAnn.id, merged.length);
          merged.push(threadAnn);
        } else {
          const existing = merged[existingIdx];
          if ((threadAnn.thread?.length || 0) >= (existing.thread?.length || 0)) {
            merged[existingIdx] = this.mergeSyncedThread(existing, threadAnn);
          }
        }
      }
      this.annotations = merged;
    }
    if (loaded.voiceReviews) this.voiceReviews = loaded.voiceReviews;
    if (loaded.variantDecisions) this.variantDecisions = loaded.variantDecisions;
    if (loaded.userPrompt !== undefined) this.userPrompt = loaded.userPrompt;
    if (loaded.dockPosition) this.dockPosition = loaded.dockPosition;
    if (loaded.commentDraftText !== undefined) this.commentDraftText = loaded.commentDraftText;
    if (loaded.hotkeys) this.hotkeys = loaded.hotkeys;
    if (loaded.dismissedUpdateVersion) this.dismissedUpdateVersion = loaded.dismissedUpdateVersion;
  }

  private saveToStorage(): void {
    if (OverlayStateManager.workbenchMode) return;
    savePersistedDraft(this.getBatch(), this.hasPendingFeedback(), this.sessionStatus);
    savePersistedThreads(this.getActiveThreads());
  }

  public static getInstance(): OverlayStateManager {
    if (!OverlayStateManager.instance) {
      OverlayStateManager.instance = new OverlayStateManager();
    }
    return OverlayStateManager.instance;
  }

  public static resetInstance(): void {
    if (OverlayStateManager.instance) {
      OverlayStateManager.instance.destroy();
      OverlayStateManager.instance = undefined;
    }
  }

  public destroy(): void {
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
    if (this.liveMutationTimer) {
      clearTimeout(this.liveMutationTimer);
      this.liveMutationTimer = null;
    }
    if (this.verificationTimer) {
      clearTimeout(this.verificationTimer);
      this.verificationTimer = null;
    }
    if (typeof window !== 'undefined' && OverlayStateManager.resizeHandler) {
      window.removeEventListener('resize', OverlayStateManager.resizeHandler);
      OverlayStateManager.resizeHandler = null;
    }
    this.wsSync.close();
    this.listeners.clear();
  }

  public resetForWorkbench(): void {
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
    if (this.liveMutationTimer) {
      clearTimeout(this.liveMutationTimer);
      this.liveMutationTimer = null;
    }
    if (this.verificationTimer) {
      clearTimeout(this.verificationTimer);
      this.verificationTimer = null;
    }

    this.activeTool = 'none';
    this.isDockMenuOpen = false;
    this.isDrawerOpen = false;
    this.isThreadPanelOpen = false;
    this.activeThreadId = null;
    this.openPinThreadId = null;
    this.autoOpenedPinIds.clear();
    this.isShortcutsPanelOpen = false;
    this.hotkeys = { ...DEFAULT_OVERLAY_HOTKEYS };
    this.dockPosition = {
      side: 'right',
      verticalAnchor: 'bottom',
      offsetY: 24,
    };
    this.activeElement = null;
    this.hoveredElement = null;
    this.commentTargetElement = null;
    this.commentTargetElements = [];
    this.commentTargetSelectedText = undefined;
    this.commentTargetBounds = undefined;
    this.commentDraftText = '';
    this.pendingPageReload = false;
    this.commentPendingScreenshot = undefined;
    this.userPrompt = '';
    this.sessionId = `workbench_${Date.now().toString(36)}`;
    this.sessionStatus = 'draft';
    this.reviewMode = 'batch';
    this.hookLease = {
      connected: false,
      agentState: 'idle',
      seenCursor: 0,
      latestCursor: 0,
    };
    this.variantSets = [];
    this.openVariantSetId = null;
    this.variantDecisions = [];
    this.activeVariantPreview.clear();
    this.verificationTargets = [];
    this.mutations = [];
    this.annotations = [];
    this.voiceReviews = [];
    this.activeVoicePins = [];
    this.agentReplies = [];
    this.updateInfo = null;
    this.dismissedUpdateVersion = null;
    this.isStoppingVoice = false;
    this.currentPathname = getRouteFromLocation();

    this.domMutations.clear();
    this.variantManager.clearOriginalSnapshots();
    VoiceRecorder.getInstance().setWorkbenchState(null);

    this.notify();
  }

  public getCurrentPathname(): string {
    return this.currentPathname || getRouteFromLocation();
  }

  private getPageMetadata(): { url: string; pathname: string; pageTitle: string } {
    return {
      url: typeof window !== 'undefined' && window.location ? window.location.href : '',
      pathname: this.getCurrentPathname(),
      pageTitle: typeof document !== 'undefined' ? document.title : '',
    };
  }

  public handleRouteChange(newPath?: string): void {
    const prevPath = this.currentPathname;
    const nextPath = newPath || getRouteFromLocation();
    const routeChanged = normalizeRoute(nextPath) !== normalizeRoute(prevPath);

    let didClear = false;
    const isDetached = (el: HTMLElement | null) =>
      !!el && (typeof document === 'undefined' || !document.body || !document.body.contains(el));

    // When the route actually changed, flush any pending activeElement mutations under the
    // previous route BEFORE updating currentPathname, then clear transient selections so
    // stale pre-commit DOM references do not survive microtask timing races.
    if (routeChanged) {
      if (this.activeElement && typeof document !== 'undefined' && document.body?.contains(this.activeElement)) {
        this.syncMutationsForElement(this.activeElement);
      }
      this.currentPathname = nextPath;
      if (
        this.activeElement ||
        this.hoveredElement ||
        this.commentTargetElement ||
        this.commentTargetElements.length > 0 ||
        this.commentTargetSelectedText !== undefined ||
        this.commentTargetBounds !== undefined
      ) {
        didClear = true;
      }
      this.activeElement = null;
      this.hoveredElement = null;
      this.commentTargetElement = null;
      this.commentTargetElements = [];
      this.commentTargetSelectedText = undefined;
      this.commentTargetBounds = undefined;
    } else {
      this.currentPathname = nextPath;
      if (isDetached(this.activeElement)) {
        this.activeElement = null;
        didClear = true;
      }
      if (isDetached(this.hoveredElement)) {
        this.hoveredElement = null;
        didClear = true;
      }
      if (this.commentTargetElements.length > 0) {
        const remaining = this.commentTargetElements.filter((el) => !isDetached(el));
        if (remaining.length !== this.commentTargetElements.length) {
          this.commentTargetElements = remaining;
          didClear = true;
        }
      }
      if (isDetached(this.commentTargetElement)) {
        this.commentTargetElement =
          this.commentTargetElements[this.commentTargetElements.length - 1] ?? null;
        if (!this.commentTargetElement) {
          this.commentTargetSelectedText = undefined;
          this.commentTargetBounds = undefined;
        }
        didClear = true;
      }
    }

    if (routeChanged || didClear) {
      this.notify();
    }
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public notify(options?: { skipSync?: boolean }): void {
    this.listeners.forEach((fn) => fn());
    if (OverlayStateManager.workbenchMode) return;
    this.saveToStorage();
    if (!options?.skipSync && (this.hasPendingFeedback() || this.sessionStatus !== 'draft')) {
      this.scheduleAutoSync();
    }
  }

  private lastSyncedDigest: string | null = null;
  private syncTimer: ReturnType<typeof setTimeout> | null = null;

  private computeSyncDigest(batch: VisualEditBatch): string {
    return `${batch.id}:${batch.status}:${batch.reviewMode ?? ''}:${batch.revisionHash ?? ''}`;
  }

  public scheduleAutoSync(): void {
    if (this.syncTimer) clearTimeout(this.syncTimer);
    this.syncTimer = setTimeout(() => {
      this.syncTimer = null;
      this.autoSync();
    }, 200);
  }

  public async autoSync(): Promise<void> {
    if (OverlayStateManager.workbenchMode) return;
    const batch = this.getBatch();
    const hasContent = this.hasPendingFeedback();

    if (!hasContent && batch.status === 'draft') {
      return;
    }

    const digest = this.computeSyncDigest(batch);
    if (digest === this.lastSyncedDigest) {
      return;
    }

    const sent = await this.wsSync.sendBatch('SYNC_SESSION', batch, {
      allowHttpFallback: hasContent,
      swallowErrors: true,
    });
    if (sent) {
      this.lastSyncedDigest = digest;
    }
  }

  public setTool(tool: ActiveTool): void {
    if (this.activeTool === tool) {
      if (this.activeTool === 'voice') {
        this.stopVoiceRecording();
        return;
      }
      this.activeTool = 'none';
    } else {
      if (this.activeTool === 'voice') {
        this.stopVoiceRecording();
      }
      this.activeTool = tool;
      if (tool === 'voice') {
        this.startVoiceRecording();
        return;
      }
    }

    if (this.activeTool !== 'none') {
      this.openPinThreadId = null;
    }
    if (this.activeTool !== 'edit') {
      this.setActiveElement(null);
    }
    if (this.activeTool !== 'comment') {
      this.commentTargetElement = null;
      this.commentTargetElements = [];
      this.commentTargetSelectedText = undefined;
      this.commentTargetBounds = undefined;
    }
    this.hoveredElement = null;
    this.notify();
  }

  public isStoppingVoice = false;

  public startVoiceRecording(): void {
    this.voiceReviewManager.startVoiceRecording();
  }

  public stopVoiceRecording(): Promise<void> {
    return this.voiceReviewManager.stopVoiceRecording();
  }

  public cancelVoiceRecording(): void {
    this.voiceReviewManager.cancelVoiceRecording();
  }

  public recordVoicePin(targetEl: HTMLElement, appendToCurrentSection: boolean = false): void {
    this.voiceReviewManager.recordVoicePin(targetEl, appendToCurrentSection);
  }

  public deleteVoiceReview(id: string): void {
    this.voiceReviewManager.deleteVoiceReview(id);
  }

  public setDockMenuOpen(val: boolean): void {
    this.isDockMenuOpen = val;
    this.notify();
  }

  public setGlassMode(mode: GlassMaterialMode): void {
    if (this.glassMode === mode) return;
    this.glassMode = mode;
    this.notify({ skipSync: true });
  }

  public setGlassTuning(patch: Partial<LiquidGlassTuning>): void {
    this.glassTuning = { ...this.glassTuning, ...patch };
    this.notify({ skipSync: true });
  }

  public resetGlassTuning(): void {
    this.glassTuning = { ...DEFAULT_LIQUID_GLASS_TUNING };
    this.notify({ skipSync: true });
  }

  public setDockPosition(pos: DockPosition): void {
    this.dockPosition = pos;
    if (!OverlayStateManager.workbenchMode) {
      saveDockPosition(pos);
    }
    this.notify();
  }

  public clampDockPosition(): void {
    if (typeof window === 'undefined') return;
    const maxOffset = Math.max(20, window.innerHeight - 80);
    if (this.dockPosition.offsetY > maxOffset) {
      this.dockPosition = {
        ...this.dockPosition,
        offsetY: maxOffset,
      };
      this.notify();
    }
  }

  public setDrawerOpen(val: boolean): void {
    this.isDrawerOpen = val;
    if (val) {
      this.isThreadPanelOpen = false;
      this.activeThreadId = null;
    }
    this.notify();
  }

  public openThreadPanel(annotationId?: string | null): void {
    const threads = this.getActiveThreads();
    this.isDrawerOpen = false;
    this.isShortcutsPanelOpen = false;
    this.isDockMenuOpen = true;
    this.isThreadPanelOpen = true;
    this.openPinThreadId = null;

    let targetId: string | null = annotationId !== undefined ? annotationId : null;
    if (annotationId === undefined && threads.length === 1) {
      targetId = threads[0].id;
    }
    this.activeThreadId = targetId;

    if (targetId) {
      this.annotations = this.annotations.map((a) =>
        a.id === targetId && a.hasUnreadReply ? { ...a, hasUnreadReply: false } : a
      );
    }
    this.notify({ skipSync: true });
  }

  public setOpenPinThreadId(annotationId: string | null): void {
    if (this.openPinThreadId === annotationId && (!annotationId || !this.annotations.find((a) => a.id === annotationId)?.hasUnreadReply)) {
      return;
    }
    this.openPinThreadId = annotationId;
    if (annotationId) {
      this.autoOpenedPinIds.add(annotationId);
      let clearedUnread = false;
      this.annotations = this.annotations.map((a) => {
        if (a.id === annotationId && a.hasUnreadReply) {
          clearedUnread = true;
          return { ...a, hasUnreadReply: false };
        }
        return a;
      });
      if (clearedUnread) {
        this.saveToStorage();
      }
    }
    this.notify({ skipSync: true });
  }

  public setActiveThread(annotationId: string | null): void {
    this.activeThreadId = annotationId;
    if (annotationId) {
      this.annotations = this.annotations.map((a) =>
        a.id === annotationId && a.hasUnreadReply ? { ...a, hasUnreadReply: false } : a
      );
    }
    this.notify({ skipSync: true });
  }

  public closeThreadPanel(): void {
    if (!this.isThreadPanelOpen && this.activeThreadId === null) return;
    this.isThreadPanelOpen = false;
    this.activeThreadId = null;
    this.notify({ skipSync: true });
  }

  public toggleThreadPanel(): void {
    if (this.isThreadPanelOpen) {
      this.closeThreadPanel();
      return;
    }
    const threads = this.getActiveThreads();
    const unread = threads.filter((t) => t.hasUnreadReply);
    if (threads.length === 1) {
      this.openThreadPanel(threads[0].id);
    } else if (unread.length === 1) {
      this.openThreadPanel(unread[0].id);
    } else {
      this.openThreadPanel(null);
    }
  }

  public markAnnotationRead(annotationId: string): void {
    const target = this.annotations.find((a) => a.id === annotationId);
    if (!target?.hasUnreadReply) return;
    this.annotations = this.annotations.map((a) =>
      a.id === annotationId ? { ...a, hasUnreadReply: false } : a
    );
    this.notify({ skipSync: true });
  }

  public addAnnotationFollowUp(annotationId: string, text: string): void {
    const message = text.trim();
    if (!message) return;
    const existing = this.annotations.find((a) => a.id === annotationId);
    if (!existing) return;

    const now = Date.now();
    const followUp: CommentThreadMessage = {
      id: `msg_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      author: 'user',
      message,
      timestamp: now,
    };

    this.annotations = this.annotations.map((a) =>
      a.id === annotationId
        ? { ...a, thread: [...(a.thread || []), followUp], hasUnreadReply: false }
        : a
    );

    if (!OverlayStateManager.workbenchMode) {
      this.wsSync.send('COMMENT_FOLLOW_UP', {
        annotationId,
        message,
        messageId: followUp.id,
        timestamp: followUp.timestamp,
        sessionId: this.sessionId,
      });
    }

    if (this.reviewMode === 'live') {
      void this.submitBatch();
    } else {
      this.sessionStatus = 'draft';
      this.notify();
    }
  }

  public resolveAnnotation(annotationId: string): void {
    const hadThread = this.annotations.some((a) => a.id === annotationId && hasAgentReply(a));
    this.annotations = this.annotations.filter((a) => a.id !== annotationId);
    this.voiceReviews = this.voiceReviews.filter((v) => v.id !== annotationId);
    this.activeVoicePins = [];
    if (this.openPinThreadId === annotationId) {
      this.openPinThreadId = null;
    }

    const remainingThreads = this.getActiveThreads();
    if (this.activeThreadId === annotationId) {
      this.activeThreadId = remainingThreads.length === 1 ? remainingThreads[0].id : null;
    }
    if (remainingThreads.length === 0) {
      this.isThreadPanelOpen = false;
      this.activeThreadId = null;
    }

    if (!OverlayStateManager.workbenchMode && hadThread) {
      const sent = this.wsSync.send('RESOLVE_COMMENT', {
        annotationId,
        sessionId: this.sessionId,
      });
      if (!sent && typeof fetch === 'function') {
        fetch(`${BASE_PATH_PREFIX}${API_ROUTES.COMMENTS}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'resolve',
            annotationId,
            sessionId: this.sessionId,
          }),
        }).catch(() => {});
      }
    }

    if (this.reviewMode === 'batch') {
      this.sessionStatus = 'draft';
    }
    this.notify();
  }

  public setShortcutsPanelOpen(open: boolean): void {
    if (this.isShortcutsPanelOpen === open && (!open || (this.isDrawerOpen && this.isDockMenuOpen))) {
      return;
    }
    this.isShortcutsPanelOpen = open;
    if (open) {
      this.isDrawerOpen = true;
      this.isThreadPanelOpen = false;
      this.activeThreadId = null;
      this.isDockMenuOpen = true;
    }
    this.notify({ skipSync: true });
  }

  public setHotkey(action: OverlayHotkeyAction, binding: string): void {
    const normalized = binding === '' ? '' : normalizeHotkey(binding);
    if (binding !== '' && !normalized) {
      return;
    }

    const next: OverlayHotkeys = { ...this.hotkeys, [action]: normalized };
    if (normalized) {
      (Object.keys(next) as OverlayHotkeyAction[]).forEach((otherAction) => {
        if (otherAction !== action && next[otherAction] === normalized) {
          next[otherAction] = '';
        }
      });
    }

    this.hotkeys = next;
    if (!OverlayStateManager.workbenchMode) {
      saveHotkeys(next);
    }
    this.notify({ skipSync: true });
  }

  public resetHotkeys(): void {
    this.hotkeys = { ...DEFAULT_OVERLAY_HOTKEYS };
    if (!OverlayStateManager.workbenchMode) {
      clearHotkeys();
    }
    this.notify({ skipSync: true });
  }

  public getSnapshotForElement(el: HTMLElement): ElementSnapshot | undefined {
    return this.domMutations.getSnapshot(el);
  }

  public resetElementProperty(el: HTMLElement, property: string): void {
    this.domMutations.resetElementProperty(el, property);
    this.syncMutationsForElement(el);
    this.notify();
  }


  public setHoveredElement(el: HTMLElement | null): void {
    if (this.hoveredElement === el) return;
    this.hoveredElement = el;
    this.notify();
  }

  public setActiveElement(el: HTMLElement | null): void {
    if (this.activeElement === el) return;

    if (this.activeElement) {
      this.syncMutationsForElement(this.activeElement);
    }

    this.activeElement = el;
    if (el) {
      this.captureInitialSnapshot(el);
    }
    this.notify();
  }

  public isComposingComment(): boolean {
    return this.annotationManager.isComposingComment();
  }

  public setCommentDraftText(text: string): void {
    this.annotationManager.setCommentDraftText(text);
  }

  public setCommentTarget(
    el: HTMLElement | null,
    options?: { selectedText?: string; bounds?: { x: number; y: number; width: number; height: number }; screenshot?: string }
  ): void {
    if (el !== null) {
      this.openPinThreadId = null;
    }
    this.annotationManager.setCommentTarget(el, options);
  }

  public setPendingScreenshot(screenshot?: string): void {
    this.annotationManager.setPendingScreenshot(screenshot);
  }

  public toggleCommentTarget(el: HTMLElement): void {
    this.annotationManager.toggleCommentTarget(el);
  }

  public removeCommentTarget(el: HTMLElement): void {
    this.annotationManager.removeCommentTarget(el);
  }

  public addComment(
    comment: string,
    el?: HTMLElement,
    options?: { selectedText?: string; bounds?: { x: number; y: number; width: number; height: number }; screenshot?: string }
  ): void {
    this.annotationManager.addComment(comment, el, options);
  }

  public snapElementToComposer(el: HTMLElement): Promise<void> {
    return this.annotationManager.snapElementToComposer(el);
  }

  public captureElementScreenshot(el: HTMLElement, commentText?: string): Promise<CommentAnnotation | null> {
    return this.annotationManager.captureElementScreenshot(el, commentText);
  }

  public updateAnnotation(id: string, newText: string): void {
    this.annotationManager.updateAnnotation(id, newText);
  }

  public deleteAnnotation(id: string): void {
    const target = this.annotations.find((a) => a.id === id);
    if (hasAgentReply(target)) {
      this.resolveAnnotation(id);
      return;
    }
    this.annotationManager.deleteAnnotation(id);
  }

  public setUserPrompt(prompt: string): void {
    this.userPrompt = prompt;
    this.notify();
  }

  public captureInitialSnapshot(el: HTMLElement): void {
    this.domMutations.captureInitialSnapshot(el);
  }

  private applyActiveDomMutation(mutate: (el: HTMLElement) => void): void {
    if (!this.activeElement) return;
    mutate(this.activeElement);
    this.syncMutationsForElement(this.activeElement);
    this.scheduleLiveMutationSubmit();
    this.notify();
  }

  public updateElementStyle(property: string, value: string): void {
    this.applyActiveDomMutation((el) => this.domMutations.updateElementStyle(el, property, value));
  }

  public updateElementText(newText: string): void {
    this.applyActiveDomMutation((el) => this.domMutations.updateElementText(el, newText));
  }

  public addClass(className: string): void {
    if (!className.trim()) return;
    this.applyActiveDomMutation((el) => this.domMutations.addClass(el, className));
  }

  public removeClass(className: string): void {
    if (!className.trim()) return;
    this.applyActiveDomMutation((el) => this.domMutations.removeClass(el, className));
  }

  public deleteElement(): void {
    if (!this.activeElement) return;
    const mutation = this.domMutations.deleteElement(this.activeElement, this.getPageMetadata());
    this.mutations.push(mutation);
    this.setActiveElement(null);
    this.scheduleLiveMutationSubmit();
    this.notify();
  }

  public duplicateElement(): void {
    if (!this.activeElement || !this.activeElement.parentElement) return;
    const { clone, mutation } = this.domMutations.duplicateElement(this.activeElement, this.getPageMetadata());
    this.mutations.push(mutation);
    this.setActiveElement(clone);
    this.scheduleLiveMutationSubmit();
    this.notify();
  }

  public revertMutation(mutationId: string): void {
    const res = this.domMutations.revertMutation(
      mutationId,
      this.mutations,
      this.getCurrentPathname(),
      this.activeElement
    );
    this.mutations = res.remainingMutations;
    if (res.clearActive) {
      this.setActiveElement(null);
    } else if (res.needSyncTarget) {
      this.syncMutationsForElement(res.needSyncTarget);
    }
    this.notify();
  }

  public revertAll(): void {
    this.domMutations.revertAll();
    this.variantManager.revertAll();
    this.activeVariantPreview.clear();
    this.variantDecisions = [];
    this.variantSets = [];
    this.openVariantSetId = null;

    this.mutations = [];
    this.annotations = this.annotations.filter((a) => hasAgentReply(a));
    this.voiceReviews = [];
    this.activeVoicePins = [];
    this.sessionStatus = 'draft';
    this.activeElement = null;
    this.commentTargetElement = null;
    this.commentTargetElements = [];
    this.notify();
  }

  public moveElement(direction: 'up' | 'down'): void {
    if (!this.activeElement) return;
    const mutation = this.domMutations.moveElement(this.activeElement, direction, this.getPageMetadata());
    if (mutation) {
      this.mutations.push(mutation);
      this.scheduleLiveMutationSubmit();
      this.notify();
    }
  }

  public syncMutationsForElement(el: HTMLElement): void {
    this.mutations = this.domMutations.syncMutationsForElement(el, this.mutations, this.getPageMetadata());
  }

  public getBatch(): VisualEditBatch {
    if (
      this.activeElement &&
      typeof document !== 'undefined' &&
      document.body?.contains(this.activeElement) &&
      !this.variantManager.isElementVariantTarget(this.activeElement)
    ) {
      this.syncMutationsForElement(this.activeElement);
    }

    return buildBatchSnapshot({
      sessionId: this.sessionId,
      currentRoute: this.getCurrentPathname(),
      pageMeta: this.getPageMetadata(),
      appId: getLuxWindow()?.__LUX_APP_ID__,
      status: this.sessionStatus,
      reviewMode: this.reviewMode,
      userPrompt: this.userPrompt,
      activeElement: this.activeElement,
      mutations: this.mutations,
      annotations: this.getPendingAnnotations(),
      voiceReviews: this.voiceReviews,
      variantSets: this.variantSets,
      variantDecisions: this.variantDecisions,
      replies: this.agentReplies,
    });
  }

  public async submitBatch(): Promise<void> {
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
    const batch = this.getBatch();
    this.sessionStatus = 'submitted';
    batch.status = 'submitted';

    if (!OverlayStateManager.workbenchMode) {
      const sent = await this.wsSync.sendBatch('SUBMIT_BATCH', batch);
      if (sent) {
        this.lastSyncedDigest = this.computeSyncDigest(batch);
      }
    }

    this.notify({ skipSync: true });
  }
}
