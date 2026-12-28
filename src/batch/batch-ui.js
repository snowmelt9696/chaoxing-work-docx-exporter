import { prepareBatchWorks } from "./batch-transform.js";

export function queryBatchElements() {
  return {
    courseTitle: document.querySelector("#course-title"),
    courseMeta: document.querySelector("#course-meta"),
    startButton: document.querySelector("#start-button"),
    retryFailedButton: document.querySelector("#retry-failed-button"),
    cancelButton: document.querySelector("#cancel-button"),
    packButtons: [...document.querySelectorAll("[data-pack]")],
    modeButtons: [...document.querySelectorAll("[data-mode]")],
    orderButtons: [...document.querySelectorAll("[data-order]")],
    scopeButtons: [...document.querySelectorAll("[data-scope]")],
    deduplicateCheckbox: document.querySelector("#deduplicate-checkbox"),
    wrongOnlyCheckbox: document.querySelector("#wrong-only-checkbox"),
    shuffleCheckbox: document.querySelector("#shuffle-checkbox"),
    highlightCheckbox: document.querySelector("#highlight-checkbox"),
    compactCheckbox: document.querySelector("#compact-checkbox"),
    clozeCheckbox: document.querySelector("#cloze-checkbox"),
    lettersOnlyCheckbox: document.querySelector("#letters-only-checkbox"),
    skipNoAnswerCheckbox: document.querySelector("#skip-no-answer-checkbox"),
    fallbackCheckbox: document.querySelector("#fallback-checkbox"),
    moreBadge: document.querySelector("#more-badge"),
    progressCard: document.querySelector("#progress-card"),
    progressText: document.querySelector("#progress-text"),
    progressRatio: document.querySelector("#progress-ratio"),
    progressFill: document.querySelector("#progress-fill"),
    selectCompleted: document.querySelector("#select-completed"),
    invertSelection: document.querySelector("#invert-selection"),
    clearSelection: document.querySelector("#clear-selection"),
    selectionCount: document.querySelector("#selection-count"),
    searchInput: document.querySelector("#search-input"),
    listBody: document.querySelector("#list-body")
  };
}

export function formatWorkDoneSummary(work) {
  const { total, withStandardAnswer, wrongCount, imageCount } = work.stats;
  const parts = [`${total} 题`, `答案 ${withStandardAnswer}/${total}`];
  if (wrongCount > 0) parts.push(`错 ${wrongCount}`);
  if (imageCount > 0) parts.push(`${imageCount} 图`);
  return parts.join(" · ");
}

export function setProgressBar(elements, text, percent) {
  elements.progressCard.hidden = false;
  elements.progressText.textContent = text;
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  elements.progressRatio.textContent = `${clamped}%`;
  elements.progressFill.style.width = `${clamped}%`;
}

export function syncControls(elements, state, orderedItems) {
  for (const btn of elements.packButtons) {
    btn.setAttribute("aria-checked", String(btn.dataset.pack === state.packMode));
    btn.disabled = state.running;
  }
  for (const btn of elements.modeButtons) {
    btn.setAttribute("aria-checked", String(btn.dataset.mode === state.answerMode));
    btn.disabled = state.running;
  }
  for (const btn of elements.orderButtons) {
    btn.setAttribute("aria-checked", String((btn.dataset.order === "reverse") === state.reverseOrder));
    btn.disabled = state.running;
  }
  for (const btn of elements.scopeButtons) {
    btn.setAttribute("aria-checked", String(btn.dataset.scope === state.typeScope));
    btn.disabled = state.running;
  }

  elements.deduplicateCheckbox.checked = state.deduplicate;
  elements.deduplicateCheckbox.disabled = state.running;
  elements.wrongOnlyCheckbox.checked = state.wrongOnly;
  elements.wrongOnlyCheckbox.disabled = state.running;
  elements.shuffleCheckbox.checked = state.shuffle;
  elements.shuffleCheckbox.disabled = state.running;
  elements.highlightCheckbox.checked = state.highlightKeywords;
  elements.highlightCheckbox.disabled = state.running;
  elements.compactCheckbox.checked = state.compactLayout;
  elements.compactCheckbox.disabled = state.running;
  elements.clozeCheckbox.checked = Boolean(state.clozeMode);
  elements.clozeCheckbox.disabled = state.running;
  elements.lettersOnlyCheckbox.checked = Boolean(state.answerLettersOnly);
  elements.lettersOnlyCheckbox.disabled = state.running || state.answerMode === "none";
  elements.skipNoAnswerCheckbox.checked = Boolean(state.skipNoAnswer);
  elements.skipNoAnswerCheckbox.disabled = state.running || state.answerMode === "none";
  elements.fallbackCheckbox.checked = state.useFallback;
  elements.fallbackCheckbox.disabled = state.running || state.answerMode === "none";
  if (elements.moreBadge) {
    const activeMore =
      (state.reverseOrder ? 1 : 0) +
      ((state.typeScope ?? "all") !== "all" ? 1 : 0) +
      (state.compactLayout ? 1 : 0) +
      (state.clozeMode ? 1 : 0) +
      (state.highlightKeywords ? 1 : 0) +
      (state.shuffle ? 1 : 0) +
      (state.useFallback && state.answerMode !== "none" ? 1 : 0);
    elements.moreBadge.hidden = activeMore === 0;
    elements.moreBadge.textContent = `已开 ${activeMore} 项`;
  }

  const selectedList = orderedItems.filter((item) => state.selectedIds.has(item.id));
  const count = selectedList.length;
  const allCached = count > 0 && selectedList.every((item) => state.workCache.has(item.id));
  const cachedWorks = selectedList.map((item) => state.workCache.get(item.id)).filter(Boolean);
  const preview = cachedWorks.length > 0
    ? prepareBatchWorks(cachedWorks, {
        wrongOnly: state.wrongOnly,
        skipNoAnswer: Boolean(state.skipNoAnswer),
        answerMode: state.answerMode,
        useCorrectMyAnswerFallback: Boolean(state.useFallback),
        deduplicate: state.deduplicate,
        typeScope: state.typeScope ?? "all"
      })
    : null;
  const statNote = preview
    ? ` · 预计 ${preview.totalQuestions} 题${preview.removedDuplicates > 0 ? `（去重 -${preview.removedDuplicates}）` : ""}`
    : "";

  elements.selectionCount.textContent = `已选 ${count} 份${statNote}`;
  elements.startButton.textContent =
    count === 0
      ? "开始批量导出"
      : allCached
        ? preview.totalQuestions > 0
          ? `立即导出（${preview.works.length} 份 · ${preview.totalQuestions} 题）`
          : "当前筛选无可导出题目"
        : `开始批量导出（${count} 份）`;
  elements.startButton.disabled =
    state.running || count === 0 || (allCached && preview.totalQuestions === 0);
  elements.cancelButton.hidden = !state.running;

  const failedCount = state.failedIds.size;
  elements.retryFailedButton.hidden = state.running || failedCount === 0;
  elements.retryFailedButton.textContent = `仅重试失败项（${failedCount}）`;
  elements.selectCompleted.disabled = state.running;
  elements.invertSelection.disabled = state.running;
  elements.clearSelection.disabled = state.running;
}

export function applyRowResult(resultEl, resultInfo, exportable = true, isExpired = false) {
  if (!resultEl) return;
  resultEl.className = `row-result${resultInfo?.tone ? ` ${resultInfo.tone}` : ""}`;
  resultEl.textContent =
    resultInfo?.text ?? (exportable ? (isExpired ? "已过期（默认不选）" : "待抓取") : "未交（不可查看）");
  resultEl.title = resultEl.textContent;
}

export function createRowElement({ item, index, isSelected, disabled, resultInfo, onToggle }) {
  const row = document.createElement("div");
  row.className = `work-row${item.exportable ? "" : " disabled"}`;

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = isSelected;
  checkbox.disabled = disabled || !item.exportable;
  checkbox.addEventListener("change", () => onToggle(checkbox.checked));

  const num = document.createElement("span");
  num.className = "row-index";
  num.textContent = String(index + 1).padStart(2, "0");

  const title = document.createElement("span");
  title.className = "row-title";
  title.title = item.title;
  title.textContent = item.title;

  const badge = document.createElement("span");
  badge.className = `badge ${item.exportable && !item.isExpired ? "badge-ok" : "badge-muted"}`;
  badge.textContent = item.status;

  const result = document.createElement("span");
  applyRowResult(result, resultInfo, item.exportable, item.isExpired);

  row.append(checkbox, num, title, badge, result);
  return row;
}
