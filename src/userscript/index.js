import {
  buildAltExportFilename,
  formatWorkAnkiTsv,
  formatWorkMarkdown,
  formatWorkPlainText,
  triggerTextDownload
} from "../content/alt-export.js";
import { downloadWorkDocument } from "../content/docx-export.js";
import { loadWorkImages } from "../content/image-loader.js";
import { extractPageContext } from "../content/work-list-extractor.js";
import { openBatchModal } from "./batch-modal.js";
import {
  createUserscriptImageFetcher,
  loadFabBottom,
  loadUserPrefs,
  saveCourseNameHint,
  saveFabBottom,
  saveUserPrefs
} from "./gm-bridge.js";
import { renderSingleSheet } from "./modal-render.js";
import { USERSCRIPT_STYLES } from "./ui-styles.js";

const HOST_ID = "cx-docx-exporter-userscript-root";
const DRAG_THRESHOLD_PX = 6;
const FAB_MIN_BOTTOM_PX = 16;
const FAB_TOP_MARGIN_PX = 64;
const OBSERVER_DEBOUNCE_MS = 450;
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

async function runSingleExport(initialWork, state, rerender) {
  state.running = true;
  state.statusIsError = false;
  state.statusText = "正在准备导出…";
  rerender();
  try {
    let imageMap = new Map();
    if (initialWork.stats.imageCount > 0) {
      const res = await loadWorkImages(initialWork, {
        fetcher: imageFetcher,
        onProgress: ({ completed, total }) => {
          state.statusText = `正在抓取图片 ${completed}/${total}…`;
          rerender();
        }
      });
      imageMap = res.imageMap;
    }
    state.statusText = "正在生成 DOCX…";
    rerender();
    await downloadWorkDocument(initialWork, {
      answerMode: state.answerMode,
      useCorrectMyAnswerFallback: state.useFallback,
      wrongOnly: state.wrongOnly,
      imageMap
    });
    const count = state.wrongOnly ? initialWork.stats.wrongCount : initialWork.questions.length;
    state.statusText = `已开始下载，共 ${count} 题。`;
  } catch (error) {
    state.statusIsError = true;
    state.statusText = `导出失败：${error.message}`;
  } finally {
    state.running = false;
    rerender();
  }
}

async function runQuickSingleAction(kind, initialWork, state, rerender) {
  const opts = {
    answerMode: state.answerMode,
    useCorrectMyAnswerFallback: state.useFallback,
    wrongOnly: state.wrongOnly
  };
  state.statusIsError = false;
  try {
    if (kind === "copy") {
      const plain = formatWorkPlainText(initialWork, opts);
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(plain);
      else throw new Error("当前浏览器不支持剪贴板写入");
      state.statusText = "已复制题库文本到剪贴板。";
    } else {
      const isAnki = kind === "anki";
      const text = isAnki ? formatWorkAnkiTsv(initialWork, opts) : formatWorkMarkdown(initialWork, opts);
      const name = buildAltExportFilename(initialWork.documentTitle, { ...opts, kind });
      triggerTextDownload(text, name, isAnki ? "text/plain;charset=utf-8" : "text/markdown;charset=utf-8");
      state.statusText = isAnki ? "已开始下载 Anki 记忆卡导入文件。" : "已开始下载 Markdown 文件。";
    }
  } catch (error) {
    state.statusIsError = true;
    state.statusText = `操作失败：${error.message}`;
  }
  rerender();
}

function openSingleModal(shadow, initialWork) {
  const prefs = loadUserPrefs();
  const state = {
    answerMode: prefs.answerMode,
    useFallback: false,
    wrongOnly: false,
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
      container: sheet, work: initialWork, state,
      handlers: {
        onClose: close,
        onModeChange: (mode) => { state.answerMode = mode; saveUserPrefs({ ...loadUserPrefs(), answerMode: mode }); rerender(); },
        onFallbackChange: (val) => { state.useFallback = val; rerender(); },
        onWrongOnlyChange: (val) => { state.wrongOnly = val; rerender(); },
        onExport: () => runSingleExport(initialWork, state, rerender),
        onQuickExport: (kind) => runQuickSingleAction(kind, initialWork, state, rerender)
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
  const fresh = extractPageContext(document);
  if (fresh.kind === "work-list" && fresh.workList) {
    openBatchModal({ shadow: mountShadowRoot(), initialContext: fresh, createModalHost, imageFetcher });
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
    registeredMenuId = GM_registerMenuCommand(nextLabel, () => {
      openActiveModal();
    });
  }
}

function syncFabState() {
  const ctx = extractPageContext(document);
  if (ctx.kind === "course-shell") {
    saveCourseNameHint(ctx.courseName);
  }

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
  let timer = null;
  const scheduleSync = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      syncFabState();
    }, OBSERVER_DEBOUNCE_MS);
  };

  syncFabState();
  setTimeout(syncFabState, 1200);

  if (typeof MutationObserver === "function" && document.body) {
    const observer = new MutationObserver((records) => {
      const relevant = records.some((r) => r.target?.id !== HOST_ID);
      if (relevant) scheduleSync();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  window.addEventListener("hashchange", scheduleSync);
  window.addEventListener("popstate", scheduleSync);
}

setupLifecycle();
