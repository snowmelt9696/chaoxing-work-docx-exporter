import { downloadWorkDocument } from "../content/docx-export.js";
import { loadWorkImages } from "../content/image-loader.js";
import { extractPageContext } from "../content/work-list-extractor.js";
import { openBatchModal } from "./batch-modal.js";
import {
  createUserscriptImageFetcher,
  loadUserPrefs,
  saveCourseNameHint,
  saveUserPrefs
} from "./gm-bridge.js";
import { renderSingleSheet } from "./modal-render.js";
import { USERSCRIPT_STYLES } from "./ui-styles.js";

const HOST_ID = "cx-docx-exporter-userscript-root";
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
  document.body.append(host);
  return shadow;
}

function createModalHost(shadow, onClose) {
  const backdrop = document.createElement("div");
  backdrop.className = "cx-backdrop";
  const sheet = document.createElement("div");
  sheet.className = "cx-sheet";
  backdrop.append(sheet);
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
      container: sheet,
      work: initialWork,
      state,
      handlers: {
        onClose: close,
        onModeChange: (mode) => {
          state.answerMode = mode;
          saveUserPrefs({ ...loadUserPrefs(), answerMode: mode });
          rerender();
        },
        onFallbackChange: (val) => { state.useFallback = val; rerender(); },
        onWrongOnlyChange: (val) => { state.wrongOnly = val; rerender(); },
        onExport: async () => {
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
            const count = state.wrongOnly
              ? initialWork.stats.wrongCount
              : initialWork.questions.length;
            state.statusText = `已开始下载，共 ${count} 题。`;
          } catch (error) {
            state.statusIsError = true;
            state.statusText = `导出失败：${error.message}`;
          } finally {
            state.running = false;
            rerender();
          }
        }
      }
    });
  };
  rerender();
}

function bootUserscript(allowRetry = true) {
  const ctx = extractPageContext(document);
  if (ctx.kind === "course-shell") {
    saveCourseNameHint(ctx.courseName);
    return;
  }
  if (ctx.kind !== "work" && ctx.kind !== "work-list") {
    if (allowRetry) setTimeout(() => bootUserscript(false), 1200);
    return;
  }

  const shadow = mountShadowRoot();
  if (shadow.querySelector(".cx-fab")) return;

  const fab = document.createElement("button");
  fab.type = "button";
  fab.className = "cx-fab";
  fab.textContent = ctx.kind === "work-list" ? "↓ 批量导出" : "↓ 导出题库";
  fab.addEventListener("click", () => {
    const fresh = extractPageContext(document);
    if (fresh.kind === "work-list" && fresh.workList) {
      openBatchModal({ shadow, initialContext: fresh, createModalHost, imageFetcher });
    } else if (fresh.kind === "work" && fresh.work) {
      openSingleModal(shadow, fresh.work);
    }
  });
  shadow.append(fab);
}

bootUserscript(true);
