export const DRAWER_CSS = `
/* Edit Review Drawer */
.ve-drawer {
  position: fixed;
  inset-block-end: 78px;
  inset-inline-end: 20px;
  inline-size: 420px;
  max-inline-size: calc(100vw - 40px);
  max-block-size: calc(100vh - 100px);
  border-radius: 22px;
  z-index: var(--ve-z-panel);
  display: flex;
  flex-direction: column;
  transition:
    inset-inline-start 0.28s var(--ve-ease-spring),
    inset-inline-end 0.28s var(--ve-ease-spring),
    inset-block-start 0.28s var(--ve-ease-spring),
    inset-block-end 0.28s var(--ve-ease-spring);
}

.ve-dock-right .ve-drawer {
  inset-inline-end: 20px;
  inset-inline-start: auto;
}

.ve-dock-left .ve-drawer {
  inset-inline-start: 20px;
  inset-inline-end: auto;
}

.ve-dock-bottom .ve-drawer {
  inset-block-end: var(--ve-panel-offset-y, 78px);
  inset-block-start: auto;
  max-block-size: calc(100vh - var(--ve-panel-offset-y, 78px) - 20px);
}

.ve-dock-top .ve-drawer {
  inset-block-start: var(--ve-panel-offset-y, 78px);
  inset-block-end: auto;
  max-block-size: calc(100vh - var(--ve-panel-offset-y, 78px) - 20px);
}

.ve-drawer-header {
  position: relative;
  z-index: 2;
  padding-block: 12px;
  padding-inline: 16px;
  background: rgba(0, 0, 0, 0.2);
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.ve-drawer-body,
.ve-drawer-footer,
.ve-thread-composer-footer {
  position: relative;
  z-index: 2;
}

.ve-drawer-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--ve-text-primary);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.48);
  display: flex;
  align-items: center;
  gap: 8px;
}

.ve-drawer-body {
  padding: 16px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ve-mutation-card {
  background: var(--ve-card-bg, rgba(0, 0, 0, 0.35));
  border: 1px solid var(--ve-card-border, rgba(255, 255, 255, 0.1));
  border-radius: 10px;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
}

.ve-mut-target {
  color: #ffffff;
  font-weight: 600;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
  font-family: ui-monospace, monospace;
  font-size: 11px;
}

.ve-mut-diff {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #f1f5f9;
}

.ve-mut-before {
  color: rgba(241, 245, 249, 0.68);
  text-decoration: line-through;
  opacity: 1;
}

.ve-mut-after {
  color: #ffffff;
  font-weight: 600;
}

.ve-textarea {
  padding-block: 8px;
  padding-inline: 10px;
  resize: vertical;
  min-block-size: 60px;
}

.ve-drawer-footer {
  padding-block: 12px;
  padding-inline: 16px;
  background: rgba(255, 255, 255, 0.04);
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.ve-btn {
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.2);
  box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.25);
  color: #ffffff;
  padding-block: 8px;
  padding-inline: 14px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: all var(--ve-transition-smooth);

  &:hover {
    background: rgba(255, 255, 255, 0.16);
    border-color: rgba(255, 255, 255, 0.35);
    transform: translateY(-0.5px);
  }

  &.primary {
    background: linear-gradient(180deg, rgba(255, 255, 255, 0.28) 0%, rgba(255, 255, 255, 0.12) 100%);
    border: 1px solid rgba(255, 255, 255, 0.45);
    box-shadow: inset 0 1.5px 1.5px rgba(255, 255, 255, 0.75), 0 6px 20px rgba(0, 0, 0, 0.4);
    color: #ffffff;

    &:hover {
      background: linear-gradient(180deg, rgba(255, 255, 255, 0.38) 0%, rgba(255, 255, 255, 0.2) 100%);
      border-color: rgba(255, 255, 255, 0.65);
      box-shadow: inset 0 2px 2px rgba(255, 255, 255, 0.9), 0 8px 26px rgba(0, 0, 0, 0.5);
      transform: translateY(-0.5px);
    }
  }

  &.danger {
    background: #dc2626;

    &:hover {
      background: #b91c1c;
    }
  }
}

.ve-replies-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-block-start: 8px;
  border-top: 1px solid #334155;
  padding-block-start: 8px;
}

.ve-reply-item {
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 8px;
  padding-block: 8px;
  padding-inline: 10px;
  font-size: 11px;
}

.ve-reply-author {
  font-weight: 700;
  color: #ffffff;
  margin-block-end: 2px;
}

/* Shared Drawer & Card Helpers */
.ve-drawer-badge {
  font-size: 11px;
  color: #ffffff;
  font-weight: 600;
  background: rgba(255, 255, 255, 0.16);
  border: 1px solid rgba(255, 255, 255, 0.28);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
  padding: 1px 6px;
  border-radius: 10px;
}

.ve-drawer-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.ve-mode-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px 3px 10px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.15);
  cursor: pointer;
  user-select: none;
  transition: all 0.15s ease;
}

.ve-mode-pill.is-live {
  background: rgba(255, 255, 255, 0.18);
  border-color: rgba(255, 255, 255, 0.45);
}

.ve-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
  background: #34d399;
  box-shadow: 0 0 6px #34d399;
}

.ve-status-dot--live {
  background-color: #10b981;
  box-shadow: 0 0 6px rgba(16, 185, 129, 0.8);
}

.ve-status-dot--accent {
  background-color: #ffffff;
  box-shadow: 0 0 6px rgba(255, 255, 255, 0.8);
}

.ve-mode-label {
  font-size: 11px;
  font-weight: 600;
  color: #ffffff;
}

.ve-mode-label.is-live {
  color: #ffffff;
}

.ve-mode-track {
  width: 22px;
  height: 13px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.12);
  display: inline-flex;
  align-items: center;
  padding: 1.5px;
  box-sizing: border-box;
  transition: background 0.15s ease;
  margin-left: 2px;
}

.ve-mode-track.is-live {
  background: rgba(255, 255, 255, 0.3);
}

.ve-mode-thumb {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #94a3b8;
  transform: translateX(0);
  transition: transform 0.15s ease;
}

.ve-mode-thumb.is-live {
  background: #ffffff;
  transform: translateX(9px);
}

.ve-drawer-empty {
  padding: 36px 0;
  text-align: center;
}

.ve-drawer-empty-text {
  font-weight: 500;
  font-size: 13px;
  color: rgba(241, 245, 249, 0.84);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
}

.ve-drawer-sections {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.ve-drawer-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ve-drawer-section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.ve-drawer-section-title {
  font-size: 11px;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.92);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.ve-drawer-section-title--accent {
  color: rgba(255, 255, 255, 0.92);
}

.ve-drawer-section-title--green {
  color: rgba(255, 255, 255, 0.92);
}

.ve-drawer-autosave-bar {
  position: relative;
  z-index: 4;
  padding: 8px 16px;
  background: rgba(0, 0, 0, 0.25);
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  color: rgba(241, 245, 249, 0.84);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
  font-weight: 500;
  user-select: none;
}

.ve-drawer-autosave-status {
  display: flex;
  align-items: center;
  gap: 7px;
}

.ve-update-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.14);
  border: 1px solid rgba(255, 255, 255, 0.3);
  color: #ffffff;
  font-size: 10px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s ease;
}

.ve-drawer-version {
  font-size: 10px;
  color: rgba(241, 245, 249, 0.84);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
  font-weight: 500;
}

.ve-drawer-footer--compact {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 8px 14px;
}

.ve-footer-btn {
  flex: 0 0 auto;
  inline-size: 30px;
  block-size: 30px;
  padding: 0;
  border-radius: 9999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.ve-footer-btn:disabled {
  opacity: 0.4;
  cursor: default;
}

.ve-route-badge {
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.18);
  color: rgba(248, 250, 252, 0.84);
  font-family: monospace;
}

.ve-route-badge.is-current {
  background: rgba(255, 255, 255, 0.18);
  border-color: rgba(255, 255, 255, 0.34);
  color: #ffffff;
}

.ve-card-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
}

.ve-card-top--center {
  align-items: center;
  margin-bottom: 4px;
}

.ve-card-target-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.ve-card-target-ellipsis {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ve-card-actions {
  display: flex;
  gap: 5px;
  align-items: center;
  flex-shrink: 0;
}

.ve-card-icon-btn {
  inline-size: 26px;
  block-size: 26px;
  padding: 0;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.18);
  color: rgba(248, 250, 252, 0.88);
  cursor: pointer;
  transition: all 0.15s ease;
}

.ve-card-icon-btn:hover {
  background: rgba(255, 255, 255, 0.2);
  border-color: rgba(255, 255, 255, 0.38);
  color: #ffffff;
}

.ve-card-link {
  background: none;
  border: none;
  color: rgba(241, 245, 249, 0.84);
  cursor: pointer;
  font-size: 11px;
  font-weight: 600;
  padding: 0 2px;
}

.ve-card-link:hover {
  color: #ffffff;
}

.ve-card-link--danger {
  color: rgba(241, 245, 249, 0.84);
}

.ve-card-link--muted {
  color: rgba(241, 245, 249, 0.78);
}

.ve-card-pill-btn {
  border-radius: 5px;
  padding: 3px 8px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.1s ease;
}

.ve-card-pill-btn--accent,
.ve-card-pill-btn--blue,
.ve-card-pill-btn--danger {
  background: rgba(255, 255, 255, 0.14);
  border: 1px solid rgba(255, 255, 255, 0.28);
  color: #ffffff;
}

.ve-mut-stack {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ve-mut-added {
  color: #ffffff;
  font-weight: 600;
}

.ve-mut-removed {
  color: rgba(241, 245, 249, 0.72);
}

.ve-mut-reordered {
  color: #f1f5f9;
  font-weight: 500;
}

.ve-mut-tw {
  color: rgba(241, 245, 249, 0.86);
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.2);
  padding: 0 5px;
  border-radius: 4px;
  margin-left: 6px;
  font-size: 10px;
}

.ve-card--voice {
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.18);
}

.ve-card--screenshot {
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.18);
}

.ve-card--proposal {
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.12);
  gap: 8px;
}

.ve-card--decision {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ve-card-type-label {
  font-size: 11px;
  font-weight: 700;
  display: flex;
  align-items: center;
  gap: 4px;
}

.ve-card-type-label--voice {
  color: #ffffff;
}

.ve-card-type-label--screenshot {
  color: #ffffff;
}

.ve-target-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 6px;
}

.ve-target-chip {
  font-size: 10px;
  font-family: ui-monospace, monospace;
  background: rgba(255, 255, 255, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.24);
  color: #f8fafc;
  padding: 1px 5px;
  border-radius: 4px;
}

.ve-target-chip--voice {
  background: rgba(255, 255, 255, 0.12);
  border-color: rgba(255, 255, 255, 0.24);
  color: #f8fafc;
}

.ve-card-quote {
  font-size: 11px;
  color: #f1f5f9;
  background: rgba(255, 255, 255, 0.08);
  border-left: 2px solid rgba(255, 255, 255, 0.55);
  padding: 3px 6px;
  border-radius: 2px;
  margin-bottom: 4px;
  font-style: italic;
  word-break: break-word;
}

.ve-card-edit-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 4px;
}

.ve-card-edit-textarea {
  background: rgba(0, 0, 0, 0.45);
  color: var(--ve-text-primary, #f8fafc);
  border: 1px solid rgba(255, 255, 255, 0.25);
  border-radius: 6px;
  padding: 6px;
  font-size: 12px;
  font-family: inherit;
  resize: vertical;
  min-height: 48px;
  outline: none;
  width: 100%;
  box-sizing: border-box;
}

.ve-card-edit-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}

.ve-card-save-btn {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.28) 0%, rgba(255, 255, 255, 0.12) 100%);
  border: 1px solid rgba(255, 255, 255, 0.4);
  box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.7);
  color: #ffffff;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  padding: 3px 10px;
}

.ve-voice-section {
  background: rgba(0, 0, 0, 0.22);
  padding: 4px 6px;
  border-radius: 4px;
  font-size: 11px;
}

.ve-voice-section-title {
  color: rgba(241, 245, 249, 0.86);
  font-weight: 600;
  font-size: 10px;
}

.ve-card-comment-text {
  color: var(--ve-text-primary, #f8fafc);
  font-size: 12px;
  cursor: pointer;
}

.ve-card-screenshot-wrap {
  margin-top: 6px;
  margin-bottom: 4px;
}

.ve-card-screenshot-btn {
  display: block;
  width: 100%;
  padding: 0;
  border: none;
  background: transparent;
  border-radius: 6px;
  cursor: zoom-in;
}

.ve-shortcuts-btn {
  inline-size: 26px;
  block-size: 26px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.15);
  color: var(--ve-text-secondary);
  border-radius: 9999px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.ve-shortcuts-btn:hover {
  background: rgba(255, 255, 255, 0.14);
  color: #ffffff;
}

.ve-shortcuts-btn.is-active {
  background: rgba(255, 255, 255, 0.26);
  border-color: rgba(255, 255, 255, 0.55);
  color: #ffffff;
}

.ve-shortcuts-panel {
  background: rgba(8, 13, 24, 0.56);
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 12px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ve-shortcuts-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.ve-shortcuts-reset-btn {
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.16);
  color: var(--ve-text-secondary);
  border-radius: 6px;
  font-size: 10px;
  font-weight: 600;
  padding: 2px 7px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.ve-shortcuts-reset-btn:hover {
  background: rgba(255, 255, 255, 0.14);
  color: #ffffff;
}

.ve-shortcuts-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ve-hotkey-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.ve-hotkey-meta {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.ve-hotkey-name {
  font-size: 11px;
  font-weight: 600;
  color: var(--ve-text-primary);
}

.ve-hotkey-desc {
  font-size: 10px;
  color: var(--ve-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

@keyframes veHotkeyCapturePulse {
  0%, 100% {
    box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.45);
  }
  50% {
    box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.85);
  }
}

.ve-hotkey-btn {
  min-inline-size: 68px;
  padding: 3px 8px;
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.24);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.2);
  color: #f8fafc;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
  text-align: center;
  transition: all 0.15s ease;
}

.ve-hotkey-btn:hover {
  background: rgba(255, 255, 255, 0.18);
  border-color: rgba(255, 255, 255, 0.4);
}

.ve-hotkey-btn.is-unbound {
  color: var(--ve-text-muted);
  border-style: dashed;
}

.ve-hotkey-btn.is-capturing {
  background: rgba(255, 255, 255, 0.24);
  border-color: #ffffff;
  color: #ffffff;
  animation: veHotkeyCapturePulse 1.1s ease-in-out infinite;
}

.ve-shortcuts-hint {
  font-size: 10px;
  color: var(--ve-text-muted);
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  padding-top: 6px;
}

.ve-card-screenshot-img {
  width: 100%;
  max-height: 140px;
  object-fit: contain;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.15);
  background: rgba(0, 0, 0, 0.4);
  cursor: zoom-in;
  display: block;
}

.ve-proposal-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
  color: var(--ve-text-secondary, #cbd5e1);
}

.ve-decision-name {
  font-size: 12px;
  color: #ffffff;
  font-weight: 600;
}

.ve-variant-switcher-layer {
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  pointer-events: none;
  z-index: var(--ve-z-toolbar, 2147483645);
}

.ve-variant-bounds {
  position: absolute;
  pointer-events: none;
  box-sizing: border-box;
}

.ve-variant-corner {
  position: absolute;
  width: 7px;
  height: 7px;
  border-color: rgba(255, 255, 255, 0.45);
  border-style: solid;
  border-width: 0;
}

.ve-variant-corner--tl {
  top: 0;
  left: 0;
  border-top-width: 1.5px;
  border-left-width: 1.5px;
  border-top-left-radius: 2px;
}

.ve-variant-corner--tr {
  top: 0;
  right: 0;
  border-top-width: 1.5px;
  border-right-width: 1.5px;
  border-top-right-radius: 2px;
}

.ve-variant-corner--bl {
  bottom: 0;
  left: 0;
  border-bottom-width: 1.5px;
  border-left-width: 1.5px;
  border-bottom-left-radius: 2px;
}

.ve-variant-corner--br {
  bottom: 0;
  right: 0;
  border-bottom-width: 1.5px;
  border-right-width: 1.5px;
  border-bottom-right-radius: 2px;
}

.ve-variant-switcher-bar {
  position: fixed;
  z-index: 3;
  pointer-events: auto;
  border: 1px solid transparent;
  border-radius: 18px;
  padding: 10px 13px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 470px;
  max-width: calc(100vw - 32px);
  max-height: calc(100vh - 24px);
  overflow: hidden;
  box-sizing: border-box;
  color: #f8fafc;
  font-family: system-ui, -apple-system, sans-serif;
  user-select: none;
}

.ve-variant-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  flex-shrink: 0;
}

.ve-variant-drag-handle {
  display: flex;
  align-items: center;
  gap: 6px;
  color: rgba(241, 245, 249, 0.78);
  cursor: grab;
  flex: 1;
  min-width: 0;
  transition: color 0.15s ease;
}

.ve-variant-drag-handle:hover {
  color: #ffffff;
}

.ve-variant-drag-icon {
  flex-shrink: 0;
}

.ve-variant-title {
  font-size: 11px;
  font-weight: 600;
  color: #f8fafc;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
  letter-spacing: 0.01em;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ve-variant-header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.ve-variant-dismiss-btn,
.ve-variant-close-btn {
  inline-size: 24px;
  block-size: 24px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 9999px;
  color: rgba(226, 232, 240, 0.85);
  cursor: pointer;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: color 0.15s ease, background 0.15s ease;
}

.ve-variant-dismiss-btn:hover,
.ve-variant-close-btn:hover {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.16);
}

.ve-variant-pin {
  position: absolute;
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  block-size: 30px;
  padding: 0 11px 0 9px;
  box-sizing: border-box;
  border-radius: 9999px;
  border: 1px solid rgba(165, 180, 252, 0.45);
  background: rgba(49, 46, 129, 0.92);
  color: #ffffff;
  font-family: system-ui, -apple-system, sans-serif;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.2;
  white-space: nowrap;
  cursor: pointer;
  touch-action: none;
  user-select: none;
  transform: translate(0, -50%);
  z-index: 2;
  transition: transform 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
}

.ve-variant-pin--align-right {
  transform: translate(-100%, -50%);
}

.ve-variant-pin--decided {
  border-color: rgba(110, 231, 183, 0.5);
  background: rgba(6, 95, 70, 0.92);
}

.ve-variant-pin-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #38bdf8;
  box-shadow: 0 0 6px rgba(56, 189, 248, 0.85);
  flex-shrink: 0;
}

.ve-variant-pin-tooltip {
  position: absolute;
  bottom: 100%;
  left: 50%;
  transform: translateX(-50%) translateY(-6px);
  border-radius: 10px;
  padding: 5px 10px;
  background: rgba(15, 23, 42, 0.92);
  border: 1px solid rgba(255, 255, 255, 0.18);
  color: #f8fafc;
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
  max-width: 320px;
  pointer-events: none;
  z-index: 10;
}

.ve-variant-pin-tooltip > span:not(.ve-glass-surface):not(.ve-glass-bevel) {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ve-variant-decided-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 2px 0;
}

.ve-variant-decided-info {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
  min-width: 0;
  overflow: hidden;
}

.ve-variant-applied-badge {
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 2px 8px;
  border-radius: 9999px;
  background: rgba(255, 255, 255, 0.18);
  color: #ffffff;
  border: 1px solid rgba(255, 255, 255, 0.38);
  flex-shrink: 0;
}

.ve-variant-decided-name {
  font-size: 12px;
  font-weight: 600;
  color: #f8fafc;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ve-variant-decided-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.ve-variant-change-btn {
  background: rgba(255, 255, 255, 0.14);
  border: 1px solid rgba(255, 255, 255, 0.3);
  color: #ffffff;
  border-radius: 9999px;
  padding: 4px 11px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.1s ease;
}

.ve-variant-change-btn:hover {
  background: rgba(255, 255, 255, 0.24);
  border-color: rgba(255, 255, 255, 0.48);
  color: #ffffff;
}

.ve-variant-delete-btn {
  inline-size: 26px;
  block-size: 26px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.24);
  color: rgba(248, 250, 252, 0.9);
  border-radius: 9999px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.ve-variant-delete-btn:hover {
  background: rgba(255, 255, 255, 0.22);
  border-color: rgba(255, 255, 255, 0.45);
  color: #ffffff;
}

.ve-variant-options-row {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  gap: 6px;
  width: 100%;
  min-width: 0;
  max-height: 210px;
  overflow-y: auto;
  padding: 2px;
}

.ve-variant-options-row.is-stacked {
  gap: 5px;
}

.ve-variant-option-btn {
  background: rgba(12, 18, 32, 0.56);
  border: 1px solid rgba(255, 255, 255, 0.24);
  color: #f1f5f9;
  text-shadow: 0 1px 1.5px rgba(0, 0, 0, 0.45);
  border-radius: 9999px;
  padding: 6px 13px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.3;
  cursor: pointer;
  box-shadow: none;
  transition: all 0.1s ease;
  flex: 0 1 auto;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  white-space: normal;
  overflow-wrap: anywhere;
}

.ve-variant-options-row.is-stacked .ve-variant-option-btn {
  flex: 1 1 100%;
  border-radius: 12px;
  padding: 7px 12px;
  justify-content: flex-start;
  text-align: left;
}

.ve-variant-option-btn:hover:not(.is-selected) {
  background: rgba(15, 23, 42, 0.72);
  border-color: rgba(255, 255, 255, 0.4);
  color: #ffffff;
}

.ve-variant-option-label {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.ve-variant-option-btn.is-selected {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.9) 0%, rgba(226, 232, 240, 0.8) 100%);
  border-color: rgba(255, 255, 255, 0.95);
  color: #0f172a;
  text-shadow: none;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.85);
}

.ve-variant-footer-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.16);
  padding-top: 8px;
  min-height: 28px;
  height: auto;
  box-sizing: border-box;
  flex-shrink: 0;
}

.ve-variant-rationale {
  font-size: 11px;
  color: rgba(241, 245, 249, 0.88);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.55);
  font-style: italic;
  flex: 1;
  min-width: 0;
  line-height: 1.35;
  white-space: normal;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}

.ve-variant-rationale.is-active {
  color: #ffffff;
  font-weight: 500;
  font-style: normal;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.55);
}

.ve-variant-apply-btn {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.92) 0%, rgba(226, 232, 240, 0.82) 100%);
  border: 1px solid rgba(255, 255, 255, 0.95);
  border-radius: 9999px;
  color: #0f172a;
  text-shadow: none;
  font-size: 11px;
  font-weight: 600;
  padding: 5px 12px;
  cursor: pointer;
  white-space: nowrap;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.9);
  transition: all 0.1s ease;
  flex-shrink: 0;
}

.ve-variant-apply-btn:hover {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98) 0%, rgba(241, 245, 249, 0.9) 100%);
  border-color: #ffffff;
  color: #020617;
}

.ve-variant-original-badge {
  font-size: 10px;
  color: #e2e8f0;
  font-weight: 500;
  padding: 3px 9px;
  border-radius: 9999px;
  background: rgba(12, 18, 32, 0.52);
  border: 1px solid rgba(255, 255, 255, 0.24);
  text-shadow: 0 1px 1.5px rgba(0, 0, 0, 0.4);
  flex-shrink: 0;
}

.ve-verification-halo-layer {
  position: absolute;
  inset-block-start: 0;
  inset-inline-start: 0;
  inline-size: 0;
  block-size: 0;
  pointer-events: none;
  z-index: var(--ve-z-highlight, 2147483640);
}

.ve-verification-halo-box {
  position: absolute;
  border: 2px solid #10b981;
  border-radius: 8px;
  box-shadow: 0 0 0 4px rgba(16, 185, 129, 0.28), 0 0 24px rgba(16, 185, 129, 0.45);
  background: rgba(16, 185, 129, 0.06);
  pointer-events: none;
  transition: opacity 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease;
}

.ve-verification-halo-box--fetched {
  border-color: rgba(255, 255, 255, 0.9);
  box-shadow: 0 0 0 4px rgba(255, 255, 255, 0.22), 0 0 24px rgba(255, 255, 255, 0.45);
  background: rgba(255, 255, 255, 0.08);
}

.ve-verification-halo-badge {
  position: absolute;
  top: -24px;
  left: 0;
  color: #ffffff;
  font-size: 10px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 10px;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.ve-verification-halo-badge--inside {
  top: 4px;
  left: 4px;
}

/* Dedicated Q&A Thread Panel & Shared Thread Stream */
.ve-thread-drawer {
  position: fixed;
  inset-block-end: calc(var(--ve-panel-offset-y, 78px) + 12px);
  inset-inline-end: 20px;
  inline-size: 388px;
  max-inline-size: calc(100vw - 40px);
  max-block-size: calc(100vh - var(--ve-panel-offset-y, 78px) - 32px);
  z-index: var(--ve-z-panel);
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: transparent;
  border: none;
  box-shadow: none;
  pointer-events: none;
  overflow: visible;
  transition:
    inset-inline-start 0.28s var(--ve-ease-spring),
    inset-inline-end 0.28s var(--ve-ease-spring),
    inset-block-start 0.28s var(--ve-ease-spring),
    inset-block-end 0.28s var(--ve-ease-spring);
}

.ve-dock-right .ve-thread-drawer {
  inset-inline-end: 20px;
  inset-inline-start: auto;
}

.ve-dock-left .ve-thread-drawer {
  inset-inline-start: 20px;
  inset-inline-end: auto;
}

.ve-dock-bottom .ve-thread-drawer {
  inset-block-end: calc(var(--ve-panel-offset-y, 78px) + 12px);
  inset-block-start: auto;
}

.ve-dock-top .ve-thread-drawer {
  inset-block-start: calc(var(--ve-panel-offset-y, 78px) + 12px);
  inset-block-end: auto;
}

.ve-thread-floating-header {
  position: relative;
  z-index: 3;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 0;
  background: transparent;
  border: none;
  pointer-events: none;
  flex-shrink: 0;
}

.ve-thread-header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-inline-size: 0;
  flex: 1;
  pointer-events: none;
}

.ve-thread-drawer .ve-drawer-header-actions {
  pointer-events: none;
}

.ve-thread-header-pill,
.ve-thread-pin-btn {
  position: relative;
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 28px;
  padding: 0 11px;
  border-radius: 9999px;
  border: none;
  background: rgba(12, 18, 32, 0.64);
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
  white-space: nowrap;
  overflow: visible;
  box-sizing: border-box;
}

.ve-thread-pin-btn {
  cursor: pointer;
  transition: transform 0.15s ease;
}

.ve-thread-pin-btn:hover {
  transform: translateY(-0.5px);
}

.ve-thread-pill-label,
.ve-thread-header-pill > .ve-drawer-badge {
  position: relative;
  z-index: 2;
}

.ve-thread-drawer .ve-route-badge {
  pointer-events: auto;
  background: rgba(12, 18, 32, 0.66);
  border-color: rgba(255, 255, 255, 0.24);
  border-radius: 9999px;
  padding: 2px 8px;
  color: #f8fafc;
}

.ve-thread-pin-num {
  font-size: 11px;
  font-weight: 700;
  color: #ffffff;
  white-space: nowrap;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
}

.ve-thread-icon-btn {
  inline-size: 26px;
  block-size: 26px;
  padding: 0;
  border-radius: 9999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(12, 18, 32, 0.64);
  border: 1px solid rgba(255, 255, 255, 0.26);
  color: #f8fafc;
  cursor: pointer;
  flex-shrink: 0;
  transition: all 0.15s ease;
}

.ve-thread-icon-btn:hover {
  background: rgba(16, 24, 42, 0.78);
  border-color: rgba(255, 255, 255, 0.46);
  color: #ffffff;
}

.ve-thread-drawer-body {
  position: relative;
  z-index: 2;
  flex: 1 1 auto;
  min-block-size: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 18px 26px;
  margin-inline: -18px;
  margin-block: -8px -22px;
  pointer-events: none;
  scrollbar-width: thin;
  scrollbar-color: rgba(148, 163, 184, 0.35) transparent;
}

.ve-thread-list-body {
  gap: 10px;
}

.ve-thread-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  pointer-events: none;
}

.ve-thread-list-item {
  position: relative;
  pointer-events: auto;
  background: rgba(12, 18, 32, 0.56);
  border: none;
  border-radius: 16px;
  overflow: visible;
  transition: transform 0.16s ease, box-shadow 0.16s ease;
}

.ve-thread-list-item:hover {
  transform: translateY(-1px);
}

.ve-thread-list-open-btn {
  position: relative;
  z-index: 2;
  width: 100%;
  background: transparent;
  border: none;
  padding: 11px 40px 11px 13px;
  color: inherit;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ve-thread-list-resolve-btn {
  position: absolute;
  inset-block-start: 10px;
  inset-inline-end: 10px;
  z-index: 4;
}

.ve-thread-list-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.ve-thread-list-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-inline-size: 0;
}

.ve-thread-unread-dot {
  inline-size: 7px;
  block-size: 7px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 0 8px rgba(255, 255, 255, 0.85);
  flex-shrink: 0;
}

.ve-thread-list-preview {
  font-size: 12px;
  line-height: 1.4;
  color: #f8fafc;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.ve-thread-empty-card,
.ve-thread-quote-card,
.ve-thread-screenshot-card {
  position: relative;
  pointer-events: auto;
  border-radius: 14px;
  overflow: visible;
  box-sizing: border-box;
}

.ve-thread-empty-card {
  padding: 22px 16px;
  text-align: center;
  background: rgba(12, 18, 32, 0.56);
}

.ve-thread-empty-card > .ve-drawer-empty-text {
  position: relative;
  z-index: 2;
  margin: 0;
}

.ve-thread-quote-card {
  padding: 8px 12px;
  background: rgba(12, 18, 32, 0.56);
  font-size: 11px;
  font-style: italic;
  color: #f1f5f9;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
  word-break: break-word;
}

.ve-thread-quote-text {
  position: relative;
  z-index: 2;
  display: block;
  padding-inline-start: 8px;
  border-inline-start: 2px solid rgba(255, 255, 255, 0.55);
}

.ve-thread-screenshot-card {
  margin: 0;
  padding: 8px;
  background: rgba(12, 18, 32, 0.56);
}

.ve-thread-screenshot-card > .ve-card-screenshot-btn {
  position: relative;
  z-index: 2;
}

.ve-thread-queued-chip {
  font-size: 10px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 9999px;
  background: rgba(255, 255, 255, 0.2);
  border: 1px solid rgba(255, 255, 255, 0.42);
  color: #ffffff;
}

.ve-thread-messages {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ve-thread-messages--compact {
  gap: 6px;
  max-block-size: 220px;
  overflow-y: auto;
  padding-inline-end: 2px;
}

.ve-thread-msg {
  padding: 8px 11px;
  display: flex;
  flex-direction: column;
  min-inline-size: 0;
  font-size: 12px;
  line-height: 1.45;
  box-sizing: border-box;
}

.ve-thread-messages--compact .ve-thread-msg {
  padding: 7px 10px;
  font-size: 11.5px;
}

.ve-thread-msg--user {
  align-self: flex-end;
  max-inline-size: 82%;
  border-radius: 16px 16px 5px 16px;
  background: rgba(18, 25, 40, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.28);
}

.ve-thread-msg--agent {
  align-self: flex-start;
  max-inline-size: 86%;
  border-radius: 16px 16px 16px 5px;
  background: rgba(8, 13, 24, 0.56);
  border: 1px solid rgba(255, 255, 255, 0.16);
}

.ve-thread-msg--floating {
  position: relative;
  pointer-events: auto;
  padding: 10px 13px;
  background: transparent;
  border: none;
  overflow: visible;
}

.ve-thread-msg--floating > .ve-thread-msg-body {
  position: relative;
  z-index: 2;
}

.ve-thread-msg-body {
  color: #f8fafc;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
  word-break: break-word;
  min-inline-size: 0;
  max-inline-size: 100%;
}

.ve-thread-msg-body > * + * {
  margin-top: 6px;
}

.ve-thread-msg-body > * + .ve-thread-heading {
  margin-top: 9px;
}

.ve-thread-msg-body strong {
  font-weight: 700;
  color: #ffffff;
}

.ve-thread-msg-body em {
  font-style: italic;
}

.ve-thread-del {
  text-decoration: line-through;
  color: rgba(248, 250, 252, 0.68);
}

.ve-thread-paragraph {
  margin: 0;
}

.ve-thread-heading {
  margin: 0;
  font-weight: 700;
  line-height: 1.3;
  letter-spacing: -0.01em;
  color: #ffffff;
}

.ve-thread-h1 {
  font-size: 1.18em;
}

.ve-thread-h2 {
  font-size: 1.1em;
}

.ve-thread-h3 {
  font-size: 1.02em;
}

.ve-thread-bullets,
.ve-thread-ordered-list {
  margin: 0;
  padding-inline-start: 16px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.ve-thread-task-item {
  list-style: none;
  margin-inline-start: -16px;
  display: flex;
  align-items: flex-start;
  gap: 6px;
}

.ve-thread-task-check {
  flex-shrink: 0;
  font-size: 1em;
  line-height: 1.35;
  color: rgba(248, 250, 252, 0.72);
}

.ve-thread-task-check.is-checked {
  color: #86efac;
}

.ve-thread-link {
  color: #93c5fd;
  text-decoration: underline;
  text-decoration-color: rgba(147, 197, 253, 0.45);
  text-underline-offset: 2px;
  cursor: pointer;
}

.ve-thread-link:hover {
  color: #bfdbfe;
  text-decoration-color: rgba(191, 219, 254, 0.85);
}

.ve-thread-blockquote {
  margin: 0;
  padding: 2px 0 2px 10px;
  border-inline-start: 2px solid rgba(255, 255, 255, 0.42);
  color: rgba(248, 250, 252, 0.88);
}

.ve-thread-blockquote > * + * {
  margin-top: 4px;
}

.ve-thread-hr {
  margin: 4px 0;
  border: none;
  border-top: 1px solid rgba(255, 255, 255, 0.22);
}

.ve-thread-inline-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.92em;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(8, 12, 22, 0.62);
  border: 1px solid rgba(255, 255, 255, 0.18);
  color: #ffffff;
}

.ve-thread-code-wrap {
  border-radius: 7px;
  background: rgba(6, 10, 18, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.18);
  overflow: hidden;
  max-inline-size: 100%;
}

.ve-thread-code-lang {
  padding: 3px 9px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: lowercase;
  color: rgba(226, 232, 240, 0.72);
  background: rgba(255, 255, 255, 0.05);
  border-bottom: 1px solid rgba(255, 255, 255, 0.12);
}

.ve-thread-code-block {
  margin: 0;
  padding: 7px 9px;
  border-radius: 7px;
  background: rgba(6, 10, 18, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.18);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  line-height: 1.45;
  color: #f8fafc;
  overflow-x: auto;
  white-space: pre;
}

.ve-thread-code-wrap > .ve-thread-code-block {
  margin: 0;
  border: none;
  border-radius: 0;
  background: transparent;
}

.ve-thread-table-wrap {
  overflow-x: auto;
  max-inline-size: 100%;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(6, 10, 18, 0.56);
}

.ve-thread-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 11px;
  line-height: 1.38;
  text-align: left;
}

.ve-thread-table th,
.ve-thread-table td {
  padding: 4px 8px;
  vertical-align: top;
  border-bottom: 1px solid rgba(255, 255, 255, 0.12);
  border-inline-end: 1px solid rgba(255, 255, 255, 0.1);
}

.ve-thread-table th:last-child,
.ve-thread-table td:last-child {
  border-inline-end: none;
}

.ve-thread-table tr:last-child td {
  border-bottom: none;
}

.ve-thread-table th {
  font-weight: 600;
  color: #ffffff;
  background: rgba(255, 255, 255, 0.08);
}

.ve-thread-composer-footer {
  position: relative;
  z-index: 3;
  padding: 0;
  background: transparent;
  border: none;
  pointer-events: none;
  flex-shrink: 0;
}

.ve-thread-composer {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ve-thread-composer-row {
  display: flex;
  align-items: flex-end;
  gap: 6px;
}

.ve-thread-input-shell {
  position: relative;
  flex: 1;
  min-inline-size: 0;
  border-radius: 18px;
  pointer-events: auto;
  overflow: visible;
  display: flex;
  align-items: center;
  background: rgba(12, 18, 32, 0.56);
}

.ve-thread-input {
  display: block;
  margin: 0;
  flex: 1;
  min-inline-size: 0;
  background: rgba(8, 13, 24, 0.58);
  border: 1px solid rgba(255, 255, 255, 0.24);
  border-radius: 16px;
  padding: 8px 12px;
  color: #ffffff;
  font-family: inherit;
  font-size: 12px;
  line-height: 18px;
  resize: none;
  outline: none;
  box-sizing: border-box;
  overflow-y: hidden;
  transition: border-color 0.15s ease, background 0.15s ease;
}

.ve-thread-input-shell > .ve-thread-input {
  position: relative;
  z-index: 2;
  width: 100%;
  background: transparent;
  border: none;
  border-radius: inherit;
  padding: 9px 13px;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
}

.ve-thread-input::placeholder {
  color: rgba(241, 245, 249, 0.64);
}

.ve-thread-input:focus {
  background: rgba(8, 13, 24, 0.68);
  border-color: rgba(255, 255, 255, 0.45);
}

.ve-thread-input-shell > .ve-thread-input:focus {
  background: transparent;
  border: none;
}

.ve-thread-composer--compact .ve-thread-input {
  padding: 7px 10px;
  font-size: 11.5px;
  line-height: 16px;
  border-radius: 14px;
}

.ve-thread-composer--compact .ve-thread-input-shell {
  border-radius: 16px;
}

.ve-thread-composer--compact .ve-thread-input-shell > .ve-thread-input {
  padding: 8px 12px;
  font-size: 11.5px;
  line-height: 16px;
}

.ve-thread-send-btn {
  inline-size: 30px;
  block-size: 30px;
  margin-block-end: 3px;
  padding: 0;
  border-radius: 9999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  pointer-events: auto;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.92) 0%, rgba(226, 232, 240, 0.82) 100%);
  border: 1px solid rgba(255, 255, 255, 0.95);
  color: #0f172a;
  cursor: pointer;
  flex-shrink: 0;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.9);
  transition: all 0.15s ease;
}

.ve-thread-composer--compact .ve-thread-send-btn {
  inline-size: 26px;
  block-size: 26px;
  border-radius: 9999px;
}

.ve-thread-send-btn:hover:not(:disabled) {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98) 0%, rgba(241, 245, 249, 0.92) 100%);
  border-color: #ffffff;
  color: #020617;
}

.ve-thread-send-btn:disabled {
  opacity: 0.38;
  cursor: default;
}

.ve-thread-submit-btn {
  height: 30px;
  margin-block-end: 3px;
  padding: 0 11px;
  border-radius: 9999px;
  pointer-events: auto;
  background: rgba(12, 18, 32, 0.64);
  border: 1px solid rgba(255, 255, 255, 0.34);
  color: #ffffff;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: all 0.15s ease;
}

.ve-thread-composer--compact .ve-thread-submit-btn {
  height: 26px;
  padding: 0 9px;
  font-size: 10.5px;
}

.ve-thread-submit-btn:hover {
  background: rgba(16, 24, 42, 0.78);
  border-color: rgba(255, 255, 255, 0.55);
}
`;
