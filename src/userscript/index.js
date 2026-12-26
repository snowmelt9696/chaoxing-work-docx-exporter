import { openBatchModal } from "./batch-modal.js";
import { detectDeepPageContext, hasSameOriginParent } from "./frame-detect.js";
import {
  createUserscriptHtmlFetcher,
  createUserscriptImageFetcher,
  loadFabBottom,
  loadUserPrefs,
  saveCourseNameHint,
  saveFabBottom,
  saveUserPrefs
} from "./gm-bridge.js";
import { renderSingleSheet } from "./modal-render.js";
import { runQuickSingleAction, runSingleExport } from "./single-actions.js";
import { USERSCRIPT_STYLES } from "./ui-styles.js";

const HOST_ID = "cx-docx-exporter-userscript-root";
const DRAG_THRESHOLD_PX = 6;
const FAB_MIN_BOTTOM_PX = 16;
const FAB_TOP_MARGIN_PX = 64;
const OBSERVER_DEBOUNCE_MS = 450;
const htmlFetcher = createUserscriptHtmlFetcher();
const imageFetcher = createUserscriptImageFetcher();

function mountShadowRoot() {
  let host = document.getElementById(HOST_ID);
  if (host) return host.shadowRoot;
  host = document.createElement("div");
  host.id = HOST_ID;
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = USERSCRIPT_STYLES;
  shadow.append(style);
  (document.body ?? document.documentElement).append(host);
  return shadow;
}

function createModalHost(shadow, onClose) {
  const backdrop = document.createElement("div");
  backdrop.className = "cx-backdrop";
  const shell = document.createElement("div");
  shell.className = "cx-sheet";
  const sheet = document.createElement("div");
  sheet.className = "cx-sheet-body";
  shell.append(sheet);
  backdrop.append(shell);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) onClose();
  });
  shadow.append(backdrop);
  return { backdrop, sheet };
}

function openSingleModal(shadow, initialWork) {
  const prefs = loadUserPrefs();
  const state = {
    answerMode: prefs.answerMode,
    useFallback: false,
    answerLettersOnly: Boolean(prefs.answerLettersOnly),
    skipNoAnswer: false,
    wrongOnly: false,
    shuffle: false,
    highlightKeywords: Boolean(prefs.highlightKeywords),
    compactLayout: Boolean(prefs.compactLayout),
    clozeMode: Boolean(prefs.clozeMode),
    moreOpen: false,
    selectedTypes: new Set(initialWork.stats.distinctTypes),
    running: false,
    statusText: "",
    statusIsError: false
  };

  let closed = false;
  const close = () => {
    closed = true;
    backdrop.remove();
  };
  const { backdrop, sheet } = createModalHost(shadow, close);

  const rerender = () => {
    if (closed) return;
    renderSingleSheet({
      container: sheet,
      work: initialWork,
      state,
      handlers: {
        onClose: close,
        onModeChange: (mode) => { state.answerMode = mode; saveUserPrefs({ ...loadUserPrefs(), answerMode: mode }); rerender(); },
        onFallbackChange: (val) => { state.useFallback = val; rerender(); },
        onLettersOnlyChange: (val) => { state.answerLettersOnly = val; saveUserPrefs({ ...loadUserPrefs(), answerLettersOnly: val }); rerender(); },
        onSkipNoAnswerChange: (val) => { state.skipNoAnswer = val; rerender(); },
        onWrongOnlyChange: (val) => { state.wrongOnly = val; rerender(); },
        onShuffleChange: (val) => { state.shuffle = val; rerender(); },
        onHighlightChange: (val) => { state.highlightKeywords = val; saveUserPrefs({ ...loadUserPrefs(), highlightKeywords: val }); rerender(); },
        onCompactChange: (val) => { state.compactLayout = val; saveUserPrefs({ ...loadUserPrefs(), compactLayout: val }); rerender(); },
        onClozeChange: (val) => { state.clozeMode = val; saveUserPrefs({ ...loadUserPrefs(), clozeMode: val }); rerender(); },
        onToggleMore: (open) => { state.moreOpen = open; },
        onToggleType: (type) => {
          if (state.selectedTypes.has(type) && state.selectedTypes.size > 1) state.selectedTypes.delete(type);
          else state.selectedTypes.add(type);
          rerender();
        },
        onExport: () => runSingleExport({ initialWork, state, imageFetcher, rerender }),
        onQuickExport: (kind) => runQuickSingleAction({ kind, initialWork, state, imageFetcher, rerender })
      }
    });
  };
  rerender();
}

function clampFabBottom(bottomPx) {
  const maxBottom = Math.max(FAB_MIN_BOTTOM_PX, (window.innerHeight || 700) - FAB_TOP_MARGIN_PX);
  return Math.min(maxBottom, Math.max(FAB_MIN_BOTTOM_PX, bottomPx));
}

function attachFabInteraction(fab, onTap) {
  const saved = loadFabBottom();
  if (saved !== null) fab.style.bottom = `${clampFabBottom(saved)}px`;

  let startY = 0;
  let startBottom = 0;
  let dragging = false;
  let suppressClick = false;

  fab.addEventListener("pointerdown", (e) => {
    startY = e.clientY;
    const rect = fab.getBoundingClientRect();
    startBottom = (window.innerHeight || 700) - rect.bottom;
    dragging = false;
    fab.setPointerCapture?.(e.pointerId);
  });

  fab.addEventListener("pointermove", (e) => {
    if (!startY && startY !== 0) return;
    if (e.buttons === 0 && e.pointerType === "mouse") return;
    const deltaY = startY - e.clientY;
    if (!dragging && Math.abs(deltaY) < DRAG_THRESHOLD_PX) return;
    dragging = true;
    fab.classList.add("dragging");
    fab.style.bottom = `${clampFabBottom(startBottom + deltaY)}px`;
  });

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    suppressClick = true;
    fab.classList.remove("dragging");
    saveFabBottom(Number.parseFloat(fab.style.bottom));
    setTimeout(() => { suppressClick = false; }, 120);
  };

  fab.addEventListener("pointerup", endDrag);
  fab.addEventListener("pointercancel", endDrag);
  fab.addEventListener("click", () => {
    if (!suppressClick) onTap();
  });
}

function openActiveModal() {
  const fresh = detectDeepPageContext(document);
  if (fresh.kind === "work-list" && fresh.workList) {
    openBatchModal({ shadow: mountShadowRoot(), initialContext: fresh, createModalHost, htmlFetcher, imageFetcher });
    return true;
  }
  if (fresh.kind === "work" && fresh.work) {
    openSingleModal(mountShadowRoot(), fresh.work);
    return true;
  }
  return false;
}

let registeredMenuId = null;
let registeredMenuLabel = "";

function syncMenuCommand(kind) {
  if (typeof GM_registerMenuCommand !== "function") return;
  const nextLabel =
    kind === "work-list" ? "批量导出当前学习通列表" : kind === "work" ? "导出当前页学习通题库" : "";

  if (nextLabel === registeredMenuLabel) return;
  if (registeredMenuId !== null && typeof GM_unregisterMenuCommand === "function") {
    try { GM_unregisterMenuCommand(registeredMenuId); } catch {}
    registeredMenuId = null;
  }
  registeredMenuLabel = nextLabel;
  if (nextLabel) {
    registeredMenuId = GM_registerMenuCommand(nextLabel, () => { openActiveModal(); });
  }
}

const watchedFrames = new WeakSet();

function syncFabState(onFrameLoad) {
  const ctx = detectDeepPageContext(document, (frame) => {
    if (!onFrameLoad || watchedFrames.has(frame)) return;
    watchedFrames.add(frame);
    frame.addEventListener("load", onFrameLoad);
  });
  if (ctx.kind === "course-shell") saveCourseNameHint(ctx.courseName);
  syncMenuCommand(ctx.kind);

  const host = document.getElementById(HOST_ID);
  const existingFab = host?.shadowRoot?.querySelector(".cx-fab");
  if (ctx.kind !== "work" && ctx.kind !== "work-list") {
    existingFab?.remove();
    return;
  }

  const label = ctx.kind === "work-list" ? "↓ 批量导出" : "↓ 导出题库";
  if (existingFab) {
    existingFab.textContent = label;
    return;
  }

  const shadow = mountShadowRoot();
  const fab = document.createElement("button");
  fab.type = "button";
  fab.className = "cx-fab";
  fab.textContent = label;
  fab.title = "点击导出，上下拖动可调整位置";
  attachFabInteraction(fab, openActiveModal);
  shadow.append(fab);
}

function setupLifecycle() {
  if (hasSameOriginParent()) return;
  let timer = null;
  let lastUrl = location.href;
  const scheduleSync = () => {
    if (timer) clearTimeout(timer);
    const urlChanged = location.href !== lastUrl;
    const hasFab = Boolean(document.getElementById(HOST_ID)?.shadowRoot?.querySelector(".cx-fab"));
    const delay = !urlChanged && hasFab ? 1500 : OBSERVER_DEBOUNCE_MS;
    timer = setTimeout(() => {
      timer = null;
      lastUrl = location.href;
      syncFabState(scheduleSync);
    }, delay);
  };

  syncFabState(scheduleSync);
  const t1 = setTimeout(() => syncFabState(scheduleSync), 1200);
  const t2 = setTimeout(() => syncFabState(scheduleSync), 3200);

  let observer = null;
  if (typeof MutationObserver === "function" && document.body) {
    observer = new MutationObserver((records) => {
      const relevant = records.some(
        (r) => r.target?.id !== HOST_ID && (r.addedNodes.length > 0 || r.removedNodes.length > 0)
      );
      if (relevant) scheduleSync();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  window.addEventListener("hashchange", scheduleSync);
  window.addEventListener("popstate", scheduleSync);
  window.addEventListener("pagehide", () => {
    if (timer) clearTimeout(timer);
    clearTimeout(t1);
    clearTimeout(t2);
    observer?.disconnect();
  });
}

setupLifecycle();
