import { fetchSingleWorkDetail } from "../batch/batch-fetcher.js";
import { VALID_ANSWER_MODES, getListKindMeta } from "../shared/export-config.js";
import { countSingleFilteredQuestions } from "../shared/single-export-runner.js";
import {
  loadPopupPreferences,
  loadSavedAnswerMode,
  saveAnswerMode,
  savePopupPreferences
} from "../shared/extension-storage.js";
import { runPopupDocxExport, runPopupQuickExport } from "./popup-actions.js";
import {
  buildImageStatusSuffix,
  formatScanError,
  queryPopupElements,
  renderBatchStats,
  renderSingleStats,
  renderTypeFilterChips
} from "./popup-view.js";
import { createFrameHtmlFetcher, extractFromTab, getActiveTab, openBatchExportPage } from "./tab-bridge.js";

const RESTRICTED_URL_PATTERN = /^(?:chrome|edge|about|chrome-extension|edge-extension|view-source):/i;

const MODE_DESCRIPTIONS = {
  inline: "每道题下方附带页面标示的正确答案（选择题自动附带选项内容）。",
  end: "题目正文不含答案，在文档末尾集中附带紧凑版参考答案。",
  none: "导出的文档仅保留题目和选项，不含任何答案。"
};

const elements = queryPopupElements();

const state = {
  answerMode: "inline",
  useCorrectMyAnswerFallback: false,
  answerLettersOnly: false,
  skipNoAnswer: false,
  wrongOnly: false,
  shuffle: false,
  highlightKeywords: false,
  compactLayout: false,
  clozeMode: false,
  selectedTypes: new Set(),
  activeTabId: null,
  activeFrameId: 0,
  busy: false,
  work: null,
  batchSeed: null
};

function setBusy(busy) {
  state.busy = busy;
  elements.exportButton.disabled = busy || (!state.work && !state.batchSeed);
  elements.refreshButton.disabled = busy;
  for (const btn of [elements.copyTextButton, elements.exportMdButton, elements.exportAnkiButton, elements.exportPrintButton]) {
    btn.disabled = busy;
  }
}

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

  const missingAns = (state.work?.stats?.total ?? 0) - (state.work?.stats?.withStandardAnswer ?? 0);
  const showSkipNoAns = !state.batchSeed && state.answerMode !== "none" && missingAns > 0;
  elements.skipNoAnswerRow.hidden = !showSkipNoAns;
  elements.skipNoAnswerSwitch.setAttribute("aria-checked", String(state.skipNoAnswer));
  if (showSkipNoAns) {
    elements.skipNoAnswerDescription.textContent = `本页有 ${missingAns} 题暂无标准答案，开启后将自动跳过无答案题。`;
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
  const hasSingleWork = !state.batchSeed && Boolean(state.work?.questions?.length);
  elements.typeFilterRow.hidden = !hasSingleWork || types.length <= 1;
  elements.lettersOnlyRow.hidden = !hasSingleWork || state.answerMode === "none";
  elements.lettersOnlySwitch.setAttribute("aria-checked", String(state.answerLettersOnly));
  elements.shuffleRow.hidden = !hasSingleWork || (state.work?.questions?.length ?? 0) <= 1;
  elements.shuffleSwitch.setAttribute("aria-checked", String(state.shuffle));
  for (const [row, sw, val] of [
    [elements.highlightRow, elements.highlightSwitch, state.highlightKeywords],
    [elements.compactRow, elements.compactSwitch, state.compactLayout],
    [elements.clozeRow, elements.clozeSwitch, state.clozeMode]
  ]) {
    row.hidden = !hasSingleWork;
    sw.setAttribute("aria-checked", String(val));
  }
  if (elements.moreOptions) elements.moreOptions.hidden = !hasSingleWork;
  if (elements.moreBadge) {
    const activeMore =
      (state.compactLayout ? 1 : 0) +
      (state.clozeMode ? 1 : 0) +
      (state.highlightKeywords ? 1 : 0) +
      ((state.work?.questions?.length ?? 0) > 1 && state.shuffle ? 1 : 0);
    elements.moreBadge.hidden = activeMore === 0;
    elements.moreBadge.textContent = `已开 ${activeMore} 项`;
  }
  if (hasSingleWork) {
    const filteredCount = countSingleFilteredQuestions(state.work, state);
    elements.exportButton.textContent =
      filteredCount > 0 ? `导出 DOCX（${filteredCount} 题）` : "当前筛选无题目（0 题）";
    elements.exportButton.disabled = state.busy || filteredCount === 0;
    for (const btn of [elements.copyTextButton, elements.exportMdButton, elements.exportAnkiButton, elements.exportPrintButton]) {
      btn.disabled = state.busy || filteredCount === 0;
    }
  }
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
  state.skipNoAnswer = false;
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
    if (matched.mode === "exam-overview") {
      elements.summary.textContent = `正在自动拉取试卷：${matched.examOverview.title}…`;
      const detail = await fetchSingleWorkDetail(
        { title: matched.examOverview.title, taskUrl: matched.examOverview.followupUrls[0] },
        { fetcher: createFrameHtmlFetcher(tab.id, state.activeFrameId) }
      );
      if (!detail.ok || !detail.work) throw new Error(detail.error || "未能自动读取试卷详情，请点进查看试卷详情页后重试。");
      matched.mode = "single";
      matched.work = detail.work;
    }
    if (matched.mode === "batch") {
      state.batchSeed = {
        courseName: matched.courseName,
        workList: matched.workList
      };
      const { label } = getListKindMeta(matched.workList.listKind);
      elements.summary.textContent = `${matched.courseName} · ${label}`;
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
  if (state.busy) return;
  if (state.batchSeed) {
    setBusy(true);
    try {
      await openBatchExportPage(state.batchSeed);
      window.close();
    } catch (error) {
      setStatus(`打开批量面板失败：${error.message}`, true);
      setBusy(false);
    }
    return;
  }

  if (!state.work) return;
  setBusy(true);

  try {
    const { filteredCount, loadedCount, failedCount } = await runPopupDocxExport({ state, setStatus });
    const imageNote = buildImageStatusSuffix(loadedCount, failedCount);
    setStatus(`已开始下载，共 ${filteredCount} 题${imageNote}。`);
  } catch (error) {
    setStatus(`DOCX 生成失败：${error.message}`, true);
  } finally {
    setBusy(false);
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
  if (!state.work || state.busy) return;
  setBusy(true);
  try {
    await runPopupQuickExport({ kind, state, setStatus });
  } catch (error) {
    setStatus(`操作失败：${error.message}`, true);
  } finally {
    setBusy(false);
  }
}

function persistPopupPrefs() {
  savePopupPreferences({
    highlightKeywords: state.highlightKeywords,
    compactLayout: state.compactLayout,
    clozeMode: state.clozeMode,
    answerLettersOnly: state.answerLettersOnly
  });
}

const switchBindings = [
  [elements.fallbackSwitch, "useCorrectMyAnswerFallback", false],
  [elements.lettersOnlySwitch, "answerLettersOnly", true],
  [elements.skipNoAnswerSwitch, "skipNoAnswer", false],
  [elements.wrongOnlySwitch, "wrongOnly", false],
  [elements.shuffleSwitch, "shuffle", false],
  [elements.highlightSwitch, "highlightKeywords", true],
  [elements.compactSwitch, "compactLayout", true],
  [elements.clozeSwitch, "clozeMode", true]
];
for (const [sw, key, persist] of switchBindings) {
  sw.addEventListener("click", () => { state[key] = !state[key]; if (persist) persistPopupPrefs(); updateControls(); });
}
elements.refreshButton.addEventListener("click", scanActivePage);
elements.exportButton.addEventListener("click", handlePrimaryAction);
elements.copyTextButton.addEventListener("click", () => handleQuickExport("copy"));
elements.exportMdButton.addEventListener("click", () => handleQuickExport("markdown"));
elements.exportAnkiButton.addEventListener("click", () => handleQuickExport("anki"));
elements.exportPrintButton.addEventListener("click", () => handleQuickExport("print"));

async function init() {
  const [savedMode, savedPopupPrefs] = await Promise.all([loadSavedAnswerMode(), loadPopupPreferences()]);
  state.answerMode = savedMode;
  Object.assign(state, savedPopupPrefs);
  updateControls();
  scanActivePage();
}

init();
