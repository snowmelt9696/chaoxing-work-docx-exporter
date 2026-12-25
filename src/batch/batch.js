import {
  STORAGE_KEY_BATCH_SEED,
  loadBatchPreferences,
  loadSavedAnswerMode,
  saveAnswerMode,
  saveBatchPreferences
} from "../popup/tab-bridge.js";
import { generateBatchExport } from "./batch-export-runner.js";
import { fetchAllWorkListPages, runBatchFetch } from "./batch-fetcher.js";
import {
  createRowElement,
  formatWorkDoneSummary,
  queryBatchElements,
  setProgressBar,
  syncControls
} from "./batch-ui.js";

const elements = queryBatchElements();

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
    useFallback: state.useFallback
  });
}

function renderList() {
  const filter = state.keyword.trim().toLowerCase();
  const ordered = getOrderedItems();
  const visible = filter
    ? ordered.filter((item) => item.title.toLowerCase().includes(filter))
    : ordered;

  if (!visible.length) {
    elements.listBody.innerHTML = '<p class="empty-tip">暂无匹配项。</p>';
    return;
  }

  const rows = visible.map((item, index) =>
    createRowElement({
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
    })
  );
  elements.listBody.replaceChildren(...rows);
}

function updateRowStatus(itemId, text, tone = "") {
  state.rowStatus.set(itemId, { text, tone });
  renderList();
}

async function initBatchWorkspace() {
  const [savedMode, savedPrefs] = await Promise.all([
    loadSavedAnswerMode(),
    loadBatchPreferences()
  ]);
  state.answerMode = savedMode;
  Object.assign(state, savedPrefs);
  updateControls();

  const stored = await chrome.storage.local.get(STORAGE_KEY_BATCH_SEED);
  const seed = stored?.[STORAGE_KEY_BATCH_SEED];
  if (!seed?.workList?.items?.length) {
    elements.courseMeta.textContent = "未读取到列表数据，请回到学习通作业或考试列表页重新点击扩展图标。";
    elements.listBody.innerHTML = '<p class="empty-tip">请在学习通“课程 → 作业/考试”列表页点击扩展图标打开本页面。</p>';
    return;
  }

  state.courseName = seed.courseName || "学习通课程";
  state.listKind = seed.workList.listKind || "work";
  const noun = state.listKind === "exam" ? "考试" : state.listKind === "chapter" ? "章节" : "作业";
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
    const completedItems = state.items.filter((item) => item.exportable);
    state.selectedIds = new Set(completedItems.map((item) => item.id));

    elements.courseMeta.textContent =
      `共扫描 ${scanned.totalPages} 页 / ${state.items.length} 份${noun}（已完成可导出 ${completedItems.length} 份）`;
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
  const targetsToFetch = onlyFailed
    ? orderedSelected.filter((item) => state.failedIds.has(item.id))
    : orderedSelected.filter((item) => !state.workCache.has(item.id));

  if (!orderedSelected.length || state.running) return;
  if (onlyFailed && !targetsToFetch.length) return;

  state.running = true;
  state.abortController = new AbortController();
  const { signal } = state.abortController;
  for (const item of targetsToFetch) state.rowStatus.set(item.id, { text: "排队中…", tone: "" });
  updateControls();
  renderList();

  try {
    if (targetsToFetch.length > 0) {
      let finished = 0;
      await runBatchFetch(targetsToFetch, {
        signal,
        onItemUpdate: ({ item, status, work, error }) => {
          if (status === "loading") {
            updateRowStatus(item.id, "抓取中…", "loading");
            return;
          }
          finished += 1;
          if (status === "done" && work) {
            state.workCache.set(item.id, work);
            state.failedIds.delete(item.id);
            updateRowStatus(item.id, formatWorkDoneSummary(work), "done");
          } else if (status === "skipped") {
            state.failedIds.delete(item.id);
            updateRowStatus(item.id, error || "无测验", "");
          } else {
            state.failedIds.add(item.id);
            updateRowStatus(item.id, error || "拉取失败", "error");
          }
          setProgress(
            `正在抓取 ${finished}/${targetsToFetch.length}：${item.title}`,
            (finished / targetsToFetch.length) * 70
          );
        }
      });
    }

    if (signal.aborted) {
      setProgress("已手动停止任务（已成功抓取的结果已缓存）。", 0);
      return;
    }

    const readyWorks = orderedSelected.map((item) => state.workCache.get(item.id)).filter(Boolean);
    if (!readyWorks.length) {
      setProgress("未能提取到任何可导出的题目，请检查学习通登录状态后重试。", 0);
      return;
    }

    await generateBatchExport({
      works: readyWorks,
      failedCount: orderedSelected.filter((i) => state.failedIds.has(i.id)).length,
      config: state,
      imageCache: state.imageCache,
      setProgress
    });
  } catch (error) {
    setProgress(`批量导出失败：${error.message}`, 0);
  } finally {
    state.running = false;
    state.abortController = null;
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
elements.fallbackCheckbox.addEventListener("change", () => { state.useFallback = elements.fallbackCheckbox.checked; persistBatchPrefs(); });

function getFilteredExportableItems() {
  const filter = state.keyword.trim().toLowerCase();
  return state.items.filter(
    (item) => item.exportable && (!filter || item.title.toLowerCase().includes(filter))
  );
}

elements.selectCompleted.addEventListener("click", () => {
  for (const item of getFilteredExportableItems()) state.selectedIds.add(item.id);
  renderList();
  updateControls();
});

elements.invertSelection.addEventListener("click", () => {
  for (const item of getFilteredExportableItems()) {
    if (state.selectedIds.has(item.id)) state.selectedIds.delete(item.id);
    else state.selectedIds.add(item.id);
  }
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
