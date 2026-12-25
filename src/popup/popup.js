import { downloadWorkDocument } from "../content/docx-export.js";
import { loadWorkImages } from "../content/image-loader.js";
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
  status: document.querySelector("#status"),
  exportButton: document.querySelector("#export-button")
};

const state = {
  answerMode: "inline",
  useCorrectMyAnswerFallback: false,
  wrongOnly: false,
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
}

function renderNotices(notices) {
  elements.warningsList.innerHTML = "";
  elements.warningsList.hidden = notices.length === 0;
  for (const notice of notices) {
    const li = document.createElement("li");
    li.textContent = notice.text;
    if (notice.tone === "info") li.classList.add("info");
    elements.warningsList.append(li);
  }
}

function buildWarningNotices(stats) {
  const notices = [];
  if (stats.withStandardAnswer === 0) {
    notices.push({ text: "本页未显示标准答案，默认导出将不包含答案。", tone: "warn" });
  } else if (stats.withStandardAnswer < stats.total) {
    const missing = stats.total - stats.withStandardAnswer;
    notices.push({
      text: `有 ${missing} 题未识别到标准答案，导出时将自动跳过对应答案。`,
      tone: "warn"
    });
  }

  if (stats.imageCount > 0) {
    notices.push({
      text: `检测到 ${stats.imageCount} 张题目图片，导出时将自动抓取并嵌入文档。`,
      tone: "info"
    });
  }

  if (stats.hasEncryptedFont) {
    notices.push({
      text: "检测到疑似防复制加密字体，导出后请抽查核对文字。",
      tone: "warn"
    });
  }
  return notices;
}

function renderSingleStats(work) {
  const { stats } = work;
  const typeSummary = stats.distinctTypes
    .map((type) => `${type.replace(/题$/, "")} ${stats.typeCounts[type]}`)
    .join(" / ");
  elements.statsLine.textContent =
    `共 ${stats.total} 题（${typeSummary}）· 标准答案 ${stats.withStandardAnswer}/${stats.total}`;
  elements.statsCard.hidden = false;
  renderNotices(buildWarningNotices(stats));
}

function renderBatchStats(batchSeed) {
  const { workList } = batchSeed;
  const isExam = workList.listKind === "exam";
  const label = isExam ? "考试列表" : "作业列表";
  const completedNow = workList.items.filter((item) => item.exportable).length;
  const progressPart = workList.progressText ? ` · 进度 ${workList.progressText}` : "";
  elements.statsLine.textContent =
    `检测到${label}（当前页 ${completedNow}/${workList.items.length} 可导，共 ${workList.totalPages} 页${progressPart}）`;
  elements.statsCard.hidden = false;
  renderNotices([
    {
      text: `点击下方按钮进入全页批量导出面板，自动翻页扫描全部已完成${isExam ? "考试" : "作业"}，支持合集 DOCX、ZIP、去重与错题本。`,
      tone: "info"
    }
  ]);
}

function formatScanError(error) {
  const message = String(error?.message ?? "");
  if (/Cannot access|extensions gallery|chrome:\/\/|edge:\/\//i.test(message)) {
    return "当前页面不支持读取，请切换到学习通作业查看页或课程作业列表页。";
  }
  return message || "页面识别失败，请确认页面已加载完成后重试。";
}

async function scanActivePage() {
  elements.refreshButton.disabled = true;
  elements.exportButton.disabled = true;
  elements.statsCard.hidden = true;
  elements.exportButton.textContent = "导出 DOCX";
  state.work = null;
  state.batchSeed = null;
  state.useCorrectMyAnswerFallback = false;
  state.wrongOnly = false;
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
      renderBatchStats(state.batchSeed);
    } else {
      state.work = matched.work;
      elements.summary.textContent = state.work.documentTitle;
      renderSingleStats(state.work);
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

function buildImageStatusSuffix(loadedCount, failedCount) {
  if (loadedCount + failedCount === 0) return "";
  return failedCount > 0
    ? `（嵌入 ${loadedCount} 张图，${failedCount} 张失败已占位）`
    : `（已嵌入 ${loadedCount} 张图）`;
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

    setStatus("正在生成 DOCX…");
    await downloadWorkDocument(state.work, {
      answerMode: state.answerMode,
      useCorrectMyAnswerFallback: state.useCorrectMyAnswerFallback,
      wrongOnly: state.wrongOnly,
      imageMap
    });

    const exportedCount = state.wrongOnly
      ? state.work.stats.wrongCount
      : state.work.questions.length;
    const imageNote = buildImageStatusSuffix(loadedCount, failedCount);
    setStatus(`已开始下载，共 ${exportedCount} 题${imageNote}。`);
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

elements.fallbackSwitch.addEventListener("click", () => { state.useCorrectMyAnswerFallback = !state.useCorrectMyAnswerFallback; updateControls(); });
elements.wrongOnlySwitch.addEventListener("click", () => { state.wrongOnly = !state.wrongOnly; updateControls(); });
elements.refreshButton.addEventListener("click", scanActivePage);
elements.exportButton.addEventListener("click", handlePrimaryAction);

async function init() {
  state.answerMode = await loadSavedAnswerMode();
  updateControls();
  scanActivePage();
}

init();
