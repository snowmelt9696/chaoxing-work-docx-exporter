import { getListKindMeta } from "../shared/export-config.js";

function renderNotices(warningsList, notices) {
  warningsList.innerHTML = "";
  warningsList.hidden = notices.length === 0;
  for (const notice of notices) {
    const li = document.createElement("li");
    li.textContent = notice.text;
    if (notice.tone === "info") li.classList.add("info");
    warningsList.append(li);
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

export function renderSingleStats(elements, work) {
  const { stats } = work;
  const typeSummary = stats.distinctTypes
    .map((type) => `${type.replace(/题$/, "")} ${stats.typeCounts[type]}`)
    .join(" / ");
  elements.statsLine.textContent =
    `共 ${stats.total} 题（${typeSummary}）· 标准答案 ${stats.withStandardAnswer}/${stats.total}`;
  elements.statsCard.hidden = false;
  renderNotices(elements.warningsList, buildWarningNotices(stats));
}

export function renderBatchStats(elements, batchSeed) {
  const { workList } = batchSeed;
  const { label, batchNoun } = getListKindMeta(workList.listKind);
  const completedNow = workList.items.filter((item) => item.exportable && !item.isExpired).length;
  const expiredNow = workList.items.filter((item) => item.isExpired).length;
  const expiredPart = expiredNow > 0 ? `，已过期 ${expiredNow} 份默认不选` : "";
  const progressPart = workList.progressText ? ` · 进度 ${workList.progressText}` : "";
  elements.statsLine.textContent =
    `检测到${label}（${completedNow}/${workList.items.length} 可扫描${expiredPart}，共 ${workList.totalPages} 页${progressPart}）`;
  elements.statsCard.hidden = false;
  renderNotices(elements.warningsList, [
    {
      text: `点击下方按钮进入批量导出面板，自动提取全部${batchNoun}，支持合集 DOCX、ZIP、打印 PDF、Markdown 与 Anki。`,
      tone: "info"
    }
  ]);
}

export function formatScanError(error) {
  const message = String(error?.message ?? "");
  if (/Cannot access|extensions gallery|chrome:\/\/|edge:\/\//i.test(message)) {
    return "当前页面不支持读取，请切换到学习通作业查看页或课程作业列表页。";
  }
  return message || "页面识别失败，请确认页面已加载完成后重试。";
}

export function buildImageStatusSuffix(loadedCount, failedCount) {
  if (loadedCount + failedCount === 0) return "";
  return failedCount > 0
    ? `（嵌入 ${loadedCount} 张图，${failedCount} 张失败已占位）`
    : `（已嵌入 ${loadedCount} 张图）`;
}

export function queryPopupElements() {
  const $ = (s) => document.querySelector(s);
  return {
    summary: $("#page-summary"), refreshButton: $("#refresh-button"),
    statsCard: $("#stats-card"), statsLine: $("#stats-line"), warningsList: $("#warnings-list"),
    segments: [...document.querySelectorAll(".segment")], answerDescription: $("#answer-description"),
    fallbackRow: $("#fallback-row"), fallbackDescription: $("#fallback-description"), fallbackSwitch: $("#fallback-switch"),
    lettersOnlyRow: $("#letters-only-row"), lettersOnlySwitch: $("#letters-only-switch"),
    skipNoAnswerRow: $("#skip-no-answer-row"), skipNoAnswerDescription: $("#skip-no-answer-description"), skipNoAnswerSwitch: $("#skip-no-answer-switch"),
    wrongOnlyRow: $("#wrong-only-row"), wrongOnlyDescription: $("#wrong-only-description"), wrongOnlySwitch: $("#wrong-only-switch"),
    typeFilterRow: $("#type-filter-row"), typeChips: $("#type-chips"),
    shuffleRow: $("#shuffle-row"), shuffleSwitch: $("#shuffle-switch"),
    highlightRow: $("#highlight-row"), highlightSwitch: $("#highlight-switch"),
    compactRow: $("#compact-row"), compactSwitch: $("#compact-switch"),
    clozeRow: $("#cloze-row"), clozeSwitch: $("#cloze-switch"),
    moreOptions: $("#more-options"), moreBadge: $("#more-badge"),
    status: $("#status"), exportButton: $("#export-button"), quickActions: $("#quick-actions"),
    copyTextButton: $("#copy-text-button"), exportMdButton: $("#export-md-button"),
    exportAnkiButton: $("#export-anki-button"), exportPrintButton: $("#export-print-button")
  };
}

export function renderTypeFilterChips({ container, work, selectedTypes, onToggle }) {
  const types = work?.stats?.distinctTypes ?? [];
  container.replaceChildren(
    ...types.map((type) => {
      const btn = Object.assign(document.createElement("button"), {
        type: "button",
        className: "type-chip",
        textContent: `${type.replace(/题$/, "")} ${work.stats.typeCounts[type]}`
      });
      btn.setAttribute("aria-pressed", String(selectedTypes.has(type)));
      btn.addEventListener("click", () => onToggle(type));
      return btn;
    })
  );
}
