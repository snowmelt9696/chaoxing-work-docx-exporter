import { restoreWorkCheckpoints } from "../shared/batch-checkpoint.js";
import { getListKindMeta } from "../shared/export-config.js";
import {
  loadBatchPreferences,
  loadBatchSeed,
  loadSavedAnswerMode,
  saveAnswerMode,
  saveBatchPreferences
} from "../shared/extension-storage.js";
import {
  executeBatchExportFlow,
  invertFilteredExportable,
  selectFilteredExportable
} from "./batch-controller.js";
import { fetchAllWorkListPages } from "./batch-fetcher.js";
import {
  applyRowResult,
  createRowElement,
  formatWorkDoneSummary,
  queryBatchElements,
  setProgressBar,
  syncControls
} from "./batch-ui.js";

const elements = queryBatchElements();
const rowResultNodes = new Map();

const state = {
  courseName: "学习通课程",
  listKind: "work",
  items: [],
  selectedIds: new Set(),
  workCache: new Map(),
  imageCache: new Map(),
  failedIds: new Set(),
  rowStatus: new Map(),
  packMode: "merged",
  answerMode: "inline",
  reverseOrder: false,
  typeScope: "all",
  deduplicate: false,
  wrongOnly: false,
  shuffle: false,
  highlightKeywords: false,
  compactLayout: false,
  clozeMode: false,
  answerLettersOnly: false,
  skipNoAnswer: false,
  useFallback: false,
  keyword: "",
  running: false,
  abortController: null
};

const getOrderedItems = () => (state.reverseOrder ? [...state.items].reverse() : state.items);
const setProgress = (text, percent) => setProgressBar(elements, text, percent);
const updateControls = () => syncControls(elements, state, getOrderedItems());

function persistBatchPrefs() {
  saveBatchPreferences({
    packMode: state.packMode,
    reverseOrder: state.reverseOrder,
    typeScope: state.typeScope,
    deduplicate: state.deduplicate,
    wrongOnly: state.wrongOnly,
    shuffle: state.shuffle,
    highlightKeywords: state.highlightKeywords,
    compactLayout: state.compactLayout,
    clozeMode: state.clozeMode,
    answerLettersOnly: state.answerLettersOnly,
    skipNoAnswer: state.skipNoAnswer,
    useFallback: state.useFallback
  });
}

function renderList() {
  const prevScroll = elements.listBody.scrollTop;
  const filter = state.keyword.trim().toLowerCase();
  const ordered = getOrderedItems();
  const visible = filter
    ? ordered.filter((item) => item.title.toLowerCase().includes(filter))
    : ordered;

  rowResultNodes.clear();
  if (!visible.length) {
    elements.listBody.innerHTML = '<p class="empty-tip">暂无匹配项。</p>';
    return;
  }

  const rows = visible.map((item, index) => {
    const row = createRowElement({
      item,
      index,
      isSelected: state.selectedIds.has(item.id),
      disabled: state.running,
      resultInfo: state.rowStatus.get(item.id),
      onToggle: (checked) => {
        if (checked) state.selectedIds.add(item.id);
        else state.selectedIds.delete(item.id);
        updateControls();
      }
    });
    const resultEl = row.querySelector(".row-result");
    if (resultEl) rowResultNodes.set(item.id, { el: resultEl, exportable: item.exportable, isExpired: item.isExpired });
    return row;
  });
  elements.listBody.replaceChildren(...rows);
  if (prevScroll > 0) elements.listBody.scrollTop = prevScroll;
}

function updateRowStatus(itemId, text, tone = "") {
  const info = { text, tone };
  state.rowStatus.set(itemId, info);
  const entry = rowResultNodes.get(itemId);
  if (entry) applyRowResult(entry.el, info, entry.exportable, entry.isExpired);
}

async function initBatchWorkspace() {
  const [savedMode, savedPrefs] = await Promise.all([
    loadSavedAnswerMode(),
    loadBatchPreferences()
  ]);
  state.answerMode = savedMode;
  Object.assign(state, savedPrefs);
  updateControls();

  const seed = await loadBatchSeed();
  if (!seed?.workList?.items?.length) {
    elements.courseMeta.textContent = "未读取到列表数据，请回到学习通作业或考试列表页重新点击扩展图标。";
    elements.listBody.innerHTML = '<p class="empty-tip">请在学习通“课程 → 作业/考试”列表页点击扩展图标打开本页面。</p>';
    return;
  }

  state.courseName = seed.courseName || "学习通课程";
  state.listKind = seed.workList.listKind || "work";
  const { noun } = getListKindMeta(state.listKind);
  elements.courseTitle.textContent = `${state.courseName} · ${noun}批量导出`;
  elements.courseMeta.textContent =
    state.listKind === "chapter"
      ? `已发现 ${seed.workList.items.length} 个章节，点击开始自动扫描并提取章节测验`
      : `正在扫描全部 ${seed.workList.totalPages} 页${noun}列表…`;

  try {
    const scanned = await fetchAllWorkListPages(seed.workList, {
      onPageProgress: ({ completed, total }) => {
        setProgress(`正在扫描${noun}列表第 ${completed}/${total} 页…`, (completed / total) * 100);
      }
    });
    state.items = scanned.items;
    const restored = restoreWorkCheckpoints(state.listKind, state.items);
    for (const [id, work] of restored.entries()) {
      state.workCache.set(id, work);
      state.rowStatus.set(id, { text: `已缓存 · ${formatWorkDoneSummary(work)}`, tone: "done" });
    }
    const completedItems = state.items.filter((item) => item.exportable && !item.isExpired);
    const expiredCount = state.items.filter((item) => item.isExpired).length;
    state.selectedIds = new Set(completedItems.map((item) => item.id));

    const expiredNote = expiredCount > 0 ? `，已过期 ${expiredCount} 份默认不选` : "";
    const restoredNote = restored.size > 0 ? `，已断点恢复 ${restored.size} 份` : "";
    const warn = scanned.failedPages?.length ? `，第 ${scanned.failedPages.join("/")} 页扫描失败已跳过` : "";
    elements.courseMeta.textContent =
      `共扫描 ${scanned.totalPages} 页 / ${state.items.length} 份${noun}（已完成可导出 ${completedItems.length} 份${restoredNote}${expiredNote}${warn}）`;
    elements.progressCard.hidden = true;
    renderList();
    updateControls();
  } catch (error) {
    elements.courseMeta.textContent = `列表扫描失败：${error.message}`;
    setProgress(`扫描失败：${error.message}`, 0);
  }
}

async function runExportFlow({ onlyFailed = false } = {}) {
  const orderedSelected = getOrderedItems().filter((item) => state.selectedIds.has(item.id));
  if (!orderedSelected.length || state.running) return;
  try {
    await executeBatchExportFlow({
      orderedSelected,
      onlyFailed,
      state,
      formatDoneSummary: formatWorkDoneSummary,
      onStart: () => {
        updateControls();
        renderList();
      },
      onRowStatus: (id, text, tone) => {
        updateRowStatus(id, text, tone);
        updateControls();
      },
      onProgress: (text, pct) => setProgress(text, pct)
    });
  } catch (error) {
    setProgress(`批量导出失败：${error.message}`, 0);
  } finally {
    updateControls();
    renderList();
  }
}

for (const btn of elements.packButtons) {
  btn.addEventListener("click", () => {
    state.packMode = btn.dataset.pack;
    persistBatchPrefs();
    updateControls();
  });
}

for (const btn of elements.modeButtons) {
  btn.addEventListener("click", () => {
    state.answerMode = btn.dataset.mode;
    saveAnswerMode(state.answerMode);
    updateControls();
  });
}

for (const btn of elements.orderButtons) {
  btn.addEventListener("click", () => { state.reverseOrder = btn.dataset.order === "reverse"; persistBatchPrefs(); renderList(); updateControls(); });
}
for (const btn of elements.scopeButtons) {
  btn.addEventListener("click", () => { state.typeScope = btn.dataset.scope; persistBatchPrefs(); updateControls(); });
}

elements.deduplicateCheckbox.addEventListener("change", () => { state.deduplicate = elements.deduplicateCheckbox.checked; persistBatchPrefs(); });
elements.wrongOnlyCheckbox.addEventListener("change", () => { state.wrongOnly = elements.wrongOnlyCheckbox.checked; persistBatchPrefs(); });
elements.shuffleCheckbox.addEventListener("change", () => { state.shuffle = elements.shuffleCheckbox.checked; persistBatchPrefs(); });
elements.highlightCheckbox.addEventListener("change", () => { state.highlightKeywords = elements.highlightCheckbox.checked; persistBatchPrefs(); });
elements.compactCheckbox.addEventListener("change", () => { state.compactLayout = elements.compactCheckbox.checked; persistBatchPrefs(); });
elements.clozeCheckbox.addEventListener("change", () => { state.clozeMode = elements.clozeCheckbox.checked; persistBatchPrefs(); });
elements.lettersOnlyCheckbox.addEventListener("change", () => { state.answerLettersOnly = elements.lettersOnlyCheckbox.checked; persistBatchPrefs(); });
elements.skipNoAnswerCheckbox.addEventListener("change", () => { state.skipNoAnswer = elements.skipNoAnswerCheckbox.checked; persistBatchPrefs(); });
elements.fallbackCheckbox.addEventListener("change", () => { state.useFallback = elements.fallbackCheckbox.checked; persistBatchPrefs(); });

elements.selectCompleted.addEventListener("click", () => {
  selectFilteredExportable(state.items, state.selectedIds, state.keyword);
  renderList();
  updateControls();
});

elements.invertSelection.addEventListener("click", () => {
  invertFilteredExportable(state.items, state.selectedIds, state.keyword);
  renderList();
  updateControls();
});

elements.clearSelection.addEventListener("click", () => {
  state.selectedIds.clear();
  renderList();
  updateControls();
});

elements.searchInput.addEventListener("input", () => {
  state.keyword = elements.searchInput.value;
  renderList();
});

elements.startButton.addEventListener("click", () => runExportFlow({ onlyFailed: false }));
elements.retryFailedButton.addEventListener("click", () => runExportFlow({ onlyFailed: true }));
elements.cancelButton.addEventListener("click", () => state.abortController?.abort());

initBatchWorkspace();
