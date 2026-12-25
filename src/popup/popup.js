import {
  buildAltExportFilename,
  formatWorkAnkiTsv,
  formatWorkMarkdown,
  formatWorkPlainText,
  triggerTextDownload
} from "../content/alt-export.js";
import { downloadWorkDocument } from "../content/docx-export.js";
import { loadWorkImages } from "../content/image-loader.js";
import { buildExamPrintHtml, openPrintExamView } from "../content/print-export.js";
import { filterAndOrderQuestions } from "../content/question-filter.js";
import {
  buildImageStatusSuffix,
  formatScanError,
  renderBatchStats,
  renderSingleStats,
  renderTypeFilterChips
} from "./popup-view.js";
import {
  createFrameImageFetcher,
  extractFromTab,
  getActiveTab,
  loadSavedAnswerMode,
  openBatchExportPage,
  saveAnswerMode
} from "./tab-bridge.js";

const VALID_ANSWER_MODES = new Set(["inline", "end", "none"]);
const RESTRICTED_URL_PATTERN = /^(?:chrome|edge|about|chrome-extension|edge-extension|view-source):/i;

const MODE_DESCRIPTIONS = {
  inline: "每道题下方附带页面标示的正确答案（选择题自动附带选项内容）。",
  end: "题目正文不含答案，在文档末尾集中附带紧凑版参考答案。",
  none: "导出的文档仅保留题目和选项，不含任何答案。"
};

const elements = {
  summary: document.querySelector("#page-summary"),
  refreshButton: document.querySelector("#refresh-button"),
  statsCard: document.querySelector("#stats-card"),
  statsLine: document.querySelector("#stats-line"),
  warningsList: document.querySelector("#warnings-list"),
  segments: [...document.querySelectorAll(".segment")],
  answerDescription: document.querySelector("#answer-description"),
  fallbackRow: document.querySelector("#fallback-row"),
  fallbackDescription: document.querySelector("#fallback-description"),
  fallbackSwitch: document.querySelector("#fallback-switch"),
  wrongOnlyRow: document.querySelector("#wrong-only-row"),
  wrongOnlyDescription: document.querySelector("#wrong-only-description"),
  wrongOnlySwitch: document.querySelector("#wrong-only-switch"),
  typeFilterRow: document.querySelector("#type-filter-row"),
  typeChips: document.querySelector("#type-chips"),
  shuffleRow: document.querySelector("#shuffle-row"),
  shuffleSwitch: document.querySelector("#shuffle-switch"),
  status: document.querySelector("#status"),
  exportButton: document.querySelector("#export-button"),
  quickActions: document.querySelector("#quick-actions"),
  copyTextButton: document.querySelector("#copy-text-button"),
  exportMdButton: document.querySelector("#export-md-button"),
  exportAnkiButton: document.querySelector("#export-anki-button"),
  exportPrintButton: document.querySelector("#export-print-button")
};

const state = {
  answerMode: "inline",
  useCorrectMyAnswerFallback: false,
  wrongOnly: false,
  shuffle: false,
  selectedTypes: new Set(),
  activeTabId: null,
  activeFrameId: 0,
  work: null,
  batchSeed: null
};

function setStatus(message, isError = false) {
  elements.status.textContent = message;
  elements.status.classList.toggle("error", isError);
}

function updateControls() {
  for (const button of elements.segments) {
    button.setAttribute("aria-checked", String(button.dataset.mode === state.answerMode));
  }
  elements.answerDescription.textContent = MODE_DESCRIPTIONS[state.answerMode];
  elements.fallbackSwitch.setAttribute("aria-checked", String(state.useCorrectMyAnswerFallback));

  const fallbackCount = state.work?.stats?.withCorrectMyAnswerFallback ?? 0;
  const shouldShowFallback = !state.batchSeed && state.answerMode !== "none" && fallbackCount > 0;
  elements.fallbackRow.hidden = !shouldShowFallback;
  if (shouldShowFallback) {
    elements.fallbackDescription.textContent =
      `检测到 ${fallbackCount} 题未公布标准答案但已答对，开启后将导出为参考答案。`;
  }

  const wrongCount = state.work?.stats?.wrongCount ?? 0;
  const shouldShowWrongOnly = !state.batchSeed && wrongCount > 0;
  elements.wrongOnlyRow.hidden = !shouldShowWrongOnly;
  elements.wrongOnlySwitch.setAttribute("aria-checked", String(state.wrongOnly));
  if (shouldShowWrongOnly) {
    elements.wrongOnlyDescription.textContent =
      `检测到本页有 ${wrongCount} 道错题，开启后仅导出错题本。`;
  }

  const types = state.work?.stats?.distinctTypes ?? [];
  elements.typeFilterRow.hidden = Boolean(state.batchSeed) || types.length <= 1;
  elements.shuffleRow.hidden = Boolean(state.batchSeed) || (state.work?.questions?.length ?? 0) <= 1;
  elements.shuffleSwitch.setAttribute("aria-checked", String(state.shuffle));
  if (!elements.typeFilterRow.hidden) {
    renderTypeFilterChips({
      container: elements.typeChips,
      work: state.work,
      selectedTypes: state.selectedTypes,
      onToggle: (type) => {
        if (state.selectedTypes.has(type) && state.selectedTypes.size > 1) state.selectedTypes.delete(type);
        else state.selectedTypes.add(type);
        updateControls();
      }
    });
  }
}

async function scanActivePage() {
  elements.refreshButton.disabled = true;
  elements.exportButton.disabled = true;
  elements.statsCard.hidden = true;
  elements.quickActions.hidden = true;
  elements.exportButton.textContent = "导出 DOCX";
  state.work = null;
  state.batchSeed = null;
  state.useCorrectMyAnswerFallback = false;
  state.wrongOnly = false;
  state.shuffle = false;
  state.selectedTypes = new Set();
  elements.summary.textContent = "正在识别当前页面…";
  setStatus("");

  try {
    const tab = await getActiveTab();
    if (!tab?.id) throw new Error("未找到当前活动标签页。");
    if (RESTRICTED_URL_PATTERN.test(tab.url ?? "")) {
      throw new Error("浏览器内置页面不支持导出，请打开学习通作业页面。");
    }

    state.activeTabId = tab.id;
    const matched = await extractFromTab(tab.id);
    if (!matched) {
      throw new Error("未识别到题目或作业列表。请确认页面已加载完成。");
    }

    state.activeFrameId = matched.frameId ?? 0;
    if (matched.mode === "batch") {
      state.batchSeed = {
        courseName: matched.courseName,
        workList: matched.workList
      };
      const kindLabel = matched.workList.listKind === "exam" ? "考试列表" : "作业列表";
      elements.summary.textContent = `${matched.courseName} · ${kindLabel}`;
      elements.exportButton.textContent = "打开批量导出面板";
      renderBatchStats(elements, state.batchSeed);
    } else {
      state.work = matched.work;
      state.selectedTypes = new Set(state.work.stats.distinctTypes);
      elements.summary.textContent = state.work.documentTitle;
      elements.quickActions.hidden = false;
      renderSingleStats(elements, state.work);
    }
    updateControls();
    elements.exportButton.disabled = false;
  } catch (error) {
    elements.summary.textContent = "未识别到可导出的页面";
    updateControls();
    setStatus(formatScanError(error), true);
  } finally {
    elements.refreshButton.disabled = false;
  }
}

async function handlePrimaryAction() {
  if (state.batchSeed) {
    elements.exportButton.disabled = true;
    try {
      await openBatchExportPage(state.batchSeed);
      window.close();
    } catch (error) {
      setStatus(`打开批量面板失败：${error.message}`, true);
      elements.exportButton.disabled = false;
    }
    return;
  }

  if (!state.work) return;
  elements.exportButton.disabled = true;
  elements.refreshButton.disabled = true;

  try {
    let imageMap = new Map();
    let loadedCount = 0;
    let failedCount = 0;

    if (state.work.stats.imageCount > 0) {
      setStatus(`正在抓取图片 0/${state.work.stats.imageCount}…`);
      const frameFetcher = createFrameImageFetcher(state.activeTabId, state.activeFrameId);
      const imageResult = await loadWorkImages(state.work, {
        frameFetcher,
        onProgress: ({ completed, total }) => {
          setStatus(`正在抓取图片 ${completed}/${total}…`);
        }
      });
      imageMap = imageResult.imageMap;
      loadedCount = imageResult.loadedCount;
      failedCount = imageResult.failedCount;
    }

    const exportOpts = {
      answerMode: state.answerMode,
      useCorrectMyAnswerFallback: state.useCorrectMyAnswerFallback,
      wrongOnly: state.wrongOnly,
      allowedTypes: state.selectedTypes,
      shuffle: state.shuffle,
      imageMap
    };
    const filteredCount = filterAndOrderQuestions(state.work.questions, exportOpts).length;
    if (!filteredCount) throw new Error("当前筛选条件下没有可导出的题目。");

    setStatus("正在生成 DOCX…");
    await downloadWorkDocument(state.work, exportOpts);
    const imageNote = buildImageStatusSuffix(loadedCount, failedCount);
    setStatus(`已开始下载，共 ${filteredCount} 题${imageNote}。`);
  } catch (error) {
    setStatus(`DOCX 生成失败：${error.message}`, true);
  } finally {
    elements.exportButton.disabled = false;
    elements.refreshButton.disabled = false;
  }
}

for (const button of elements.segments) {
  button.addEventListener("click", () => {
    const mode = button.dataset.mode;
    if (!VALID_ANSWER_MODES.has(mode)) return;
    state.answerMode = mode;
    updateControls();
    saveAnswerMode(mode);
  });
}

async function handleQuickExport(kind) {
  if (!state.work) return;
  const opts = {
    answerMode: state.answerMode,
    useCorrectMyAnswerFallback: state.useCorrectMyAnswerFallback,
    wrongOnly: state.wrongOnly,
    allowedTypes: state.selectedTypes,
    shuffle: state.shuffle
  };
  try {
    if (!filterAndOrderQuestions(state.work.questions, opts).length) {
      throw new Error("当前筛选条件下没有可导出的题目。");
    }
    if (kind === "print") {
      await openPrintExamView(buildExamPrintHtml(state.work, opts));
      setStatus("已打开打印 / 存为 PDF 对话框。");
      return;
    }
    if (kind === "copy") {
      await navigator.clipboard.writeText(formatWorkPlainText(state.work, opts));
      setStatus("已复制到剪贴板，可直接粘贴到笔记或 AI 工具。");
      return;
    }
    const isAnki = kind === "anki";
    const text = isAnki ? formatWorkAnkiTsv(state.work, opts) : formatWorkMarkdown(state.work, opts);
    const filename = buildAltExportFilename(state.work.documentTitle, { ...opts, kind });
    triggerTextDownload(text, filename, isAnki ? "text/plain;charset=utf-8" : "text/markdown;charset=utf-8");
    setStatus(isAnki ? "已开始下载 Anki 记忆卡（可直接导入 Anki）。" : "已开始下载 Markdown 文件。");
  } catch (error) {
    setStatus(`操作失败：${error.message}`, true);
  }
}

elements.fallbackSwitch.addEventListener("click", () => { state.useCorrectMyAnswerFallback = !state.useCorrectMyAnswerFallback; updateControls(); });
elements.wrongOnlySwitch.addEventListener("click", () => { state.wrongOnly = !state.wrongOnly; updateControls(); });
elements.shuffleSwitch.addEventListener("click", () => { state.shuffle = !state.shuffle; updateControls(); });
elements.refreshButton.addEventListener("click", scanActivePage);
elements.exportButton.addEventListener("click", handlePrimaryAction);
elements.copyTextButton.addEventListener("click", () => handleQuickExport("copy"));
elements.exportMdButton.addEventListener("click", () => handleQuickExport("markdown"));
elements.exportAnkiButton.addEventListener("click", () => handleQuickExport("anki"));
elements.exportPrintButton.addEventListener("click", () => handleQuickExport("print"));

async function init() {
  state.answerMode = await loadSavedAnswerMode();
  updateControls();
  scanActivePage();
}

init();
