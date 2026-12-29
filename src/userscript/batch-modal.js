import {
  executeBatchExportFlow,
  invertFilteredExportable,
  selectFilteredExportable
} from "../batch/batch-controller.js";
import { fetchAllWorkListPages } from "../batch/batch-fetcher.js";
import { restoreWorkCheckpoints } from "../shared/batch-checkpoint.js";
import { loadCourseNameHint, loadUserPrefs, saveUserPrefs } from "./gm-bridge.js";
import { renderBatchSheet } from "./modal-render.js";

export function openBatchModal({ shadow, initialContext, createModalHost, htmlFetcher, imageFetcher }) {
  const prefs = loadUserPrefs();
  const state = {
    courseName: initialContext.courseName || loadCourseNameHint() || "学习通课程",
    listKind: initialContext.workList.listKind || "work",
    items: initialContext.workList.items,
    selectedIds: new Set(
      initialContext.workList.items.filter((i) => i.exportable && !i.isExpired).map((i) => i.id)
    ),
    workCache: new Map(),
    imageCache: new Map(),
    failedIds: new Set(),
    rowStatus: new Map(),
    packMode: prefs.packMode,
    answerMode: prefs.answerMode,
    reverseOrder: prefs.reverseOrder,
    typeScope: prefs.typeScope,
    deduplicate: prefs.deduplicate,
    wrongOnly: prefs.wrongOnly,
    shuffle: prefs.shuffle,
    highlightKeywords: prefs.highlightKeywords,
    compactLayout: prefs.compactLayout,
    clozeMode: Boolean(prefs.clozeMode),
    answerLettersOnly: Boolean(prefs.answerLettersOnly),
    skipNoAnswer: Boolean(prefs.skipNoAnswer),
    useFallback: prefs.useFallback,
    moreOpen: false,
    searchQuery: "",
    running: false,
    abortController: null,
    metaText: `正在扫描全部 ${initialContext.workList.totalPages} 页…`,
    statusText: "",
    statusIsError: false,
    progress: 0
  };

  let closed = false;
  let disposeHost = null;
  const scanController = new AbortController();
  const close = () => {
    scanController.abort();
    state.abortController?.abort();
    closed = true;
    disposeHost?.();
    backdrop.remove();
  };
  const { backdrop, sheet, dispose } = createModalHost(shadow, close);
  disposeHost = dispose;
  const getOrdered = () => (state.reverseOrder ? [...state.items].reverse() : state.items);
  const persist = () =>
    saveUserPrefs({
      packMode: state.packMode,
      answerMode: state.answerMode,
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

  const runBatch = async (onlyFailed) => {
    const ordered = getOrdered().filter((i) => state.selectedIds.has(i.id));
    if (!ordered.length || state.running) return;
    state.statusIsError = false;
    try {
      await executeBatchExportFlow({
        orderedSelected: ordered,
        onlyFailed,
        state,
        htmlFetcher,
        imageFetcher,
        formatDoneSummary: (work) => `${work.stats.total}题`,
        onStart: rerender,
        onRowStatus: (id, text, tone) => {
          const mappedTone = tone === "error" ? "err" : tone === "done" ? "done" : "";
          state.rowStatus.set(id, { text, tone: mappedTone });
          rerender();
        },
        onProgress: (text, pct, isErr = false) => {
          state.statusIsError = isErr;
          state.statusText = text;
          state.progress = Math.round(pct);
          rerender();
        }
      });
    } catch (error) {
      state.statusIsError = true;
      state.statusText = `批量导出失败：${error.message}`;
    } finally {
      rerender();
    }
  };

  const rerender = () => {
    if (closed) return;
    renderBatchSheet({
      container: sheet,
      state,
      orderedItems: getOrdered(),
      handlers: {
        onClose: close,
        onPackChange: (v) => { state.packMode = v; persist(); rerender(); },
        onModeChange: (v) => { state.answerMode = v; persist(); rerender(); },
        onScopeChange: (v) => { state.typeScope = v; persist(); rerender(); },
        onOrderChange: (v) => { state.reverseOrder = v; persist(); rerender(); },
        onDedupChange: (v) => { state.deduplicate = v; persist(); rerender(); },
        onWrongOnlyChange: (v) => { state.wrongOnly = v; persist(); rerender(); },
        onShuffleChange: (v) => { state.shuffle = v; persist(); rerender(); },
        onHighlightChange: (v) => { state.highlightKeywords = v; persist(); rerender(); },
        onCompactChange: (v) => { state.compactLayout = v; persist(); rerender(); },
        onClozeChange: (v) => { state.clozeMode = v; persist(); rerender(); },
        onLettersOnlyChange: (v) => { state.answerLettersOnly = v; persist(); rerender(); },
        onSkipNoAnswerChange: (v) => { state.skipNoAnswer = v; persist(); rerender(); },
        onFallbackChange: (v) => { state.useFallback = v; persist(); rerender(); },
        onToggleMore: (open) => { state.moreOpen = open; },
        onSelectAll: () => {
          selectFilteredExportable(state.items, state.selectedIds, state.searchQuery);
          rerender();
        },
        onClearAll: () => { state.selectedIds.clear(); rerender(); },
        onInvertSelection: () => {
          invertFilteredExportable(state.items, state.selectedIds, state.searchQuery);
          rerender();
        },
        onSearchChange: (val) => { state.searchQuery = val; rerender(); },
        onToggleItem: (id, checked) => {
          if (checked) state.selectedIds.add(id);
          else state.selectedIds.delete(id);
          rerender();
        },
        onStart: () => runBatch(false),
        onRetryFailed: () => runBatch(true),
        onCancel: () => state.abortController?.abort()
      }
    });
  };

  const hydrateCheckpoints = () => {
    const restored = restoreWorkCheckpoints(state.listKind, state.items);
    for (const [id, work] of restored.entries()) {
      if (state.workCache.has(id)) continue;
      state.workCache.set(id, work);
      state.rowStatus.set(id, { text: `已缓存 ${work.stats.total}题`, tone: "done" });
    }
    return restored.size;
  };
  hydrateCheckpoints();
  rerender();
  fetchAllWorkListPages(initialContext.workList, {
    ...(htmlFetcher ? { fetcher: htmlFetcher } : {}),
    signal: scanController.signal,
    onPageProgress: ({ completed, total }) => {
      if (closed) return;
      state.metaText = `正在扫描第 ${completed}/${total} 页…`;
      state.progress = total > 1 ? Math.round((completed / total) * 100) : 0;
      rerender();
    }
  })
    .then((scanned) => {
      if (closed) return;
      state.items = scanned.items;
      hydrateCheckpoints();
      const restoredCount = state.workCache.size;
      const exportable = state.items.filter((i) => i.exportable && !i.isExpired);
      const expiredCount = state.items.filter((i) => i.isExpired).length;
      state.selectedIds = new Set(exportable.map((i) => i.id));
      const restoredNote = restoredCount > 0 ? `，已恢复 ${restoredCount} 份` : "";
      const expiredNote = expiredCount > 0 ? `，已过期 ${expiredCount} 份默认不选` : "";
      const warn = scanned.failedPages?.length ? `，${scanned.failedPages.length} 页跳过` : "";
      state.metaText = `共 ${scanned.totalPages} 页 / ${state.items.length} 份（已完成 ${exportable.length} 份${restoredNote}${expiredNote}${warn}）`;
      state.progress = 0;
      rerender();
    })
    .catch((err) => {
      if (closed || scanController.signal.aborted) return;
      state.metaText = `扫描失败：${err.message}`;
      state.progress = 0;
      rerender();
    });
}
