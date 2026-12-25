import { generateBatchExport } from "../batch/batch-export-runner.js";
import { fetchAllWorkListPages, runBatchFetch } from "../batch/batch-fetcher.js";
import { loadCourseNameHint, loadUserPrefs, saveUserPrefs } from "./gm-bridge.js";
import { renderBatchSheet } from "./modal-render.js";

export function openBatchModal({ shadow, initialContext, createModalHost, imageFetcher }) {
  const prefs = loadUserPrefs();
  const state = {
    courseName: initialContext.courseName || loadCourseNameHint() || "学习通课程",
    listKind: initialContext.workList.listKind || "work",
    items: initialContext.workList.items,
    selectedIds: new Set(
      initialContext.workList.items.filter((i) => i.exportable).map((i) => i.id)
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
    useFallback: prefs.useFallback,
    searchQuery: "",
    running: false,
    abortController: null,
    metaText: `正在扫描全部 ${initialContext.workList.totalPages} 页…`,
    statusText: "",
    statusIsError: false,
    progress: 0
  };

  let closed = false;
  const close = () => {
    state.abortController?.abort();
    closed = true;
    backdrop.remove();
  };
  const { backdrop, sheet } = createModalHost(shadow, close);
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
      useFallback: state.useFallback
    });

  const runBatch = async (onlyFailed) => {
    const ordered = getOrdered().filter((i) => state.selectedIds.has(i.id));
    const toFetch = onlyFailed
      ? ordered.filter((i) => state.failedIds.has(i.id))
      : ordered.filter((i) => !state.workCache.has(i.id));
    if (!ordered.length || state.running) return;

    state.running = true;
    state.statusIsError = false;
    state.abortController = new AbortController();
    const { signal } = state.abortController;
    rerender();

    try {
      let finished = 0;
      if (toFetch.length > 0) {
        await runBatchFetch(toFetch, {
          signal,
          onItemUpdate: ({ item, status, work, error }) => {
            if (status === "loading") {
              state.rowStatus.set(item.id, { text: "抓取中…", tone: "" });
            } else {
              finished += 1;
              if (status === "done" && work) {
                state.workCache.set(item.id, work);
                state.failedIds.delete(item.id);
                state.rowStatus.set(item.id, { text: `${work.stats.total}题`, tone: "done" });
              } else if (status === "skipped") {
                state.failedIds.delete(item.id);
                state.rowStatus.set(item.id, { text: error || "无测验", tone: "" });
              } else {
                state.failedIds.add(item.id);
                state.rowStatus.set(item.id, { text: error || "失败", tone: "err" });
              }
              state.progress = Math.round((finished / toFetch.length) * 70);
              state.statusText = `正在抓取 ${finished}/${toFetch.length}：${item.title}`;
            }
            rerender();
          }
        });
      }
      if (signal.aborted) {
        state.statusText = "已停止（成功项已缓存）。";
        return;
      }
      const ready = ordered.map((i) => state.workCache.get(i.id)).filter(Boolean);
      if (!ready.length) {
        state.statusIsError = true;
        state.statusText = "未提取到有效题目，请确认登录状态。";
        return;
      }
      await generateBatchExport({
        works: ready,
        failedCount: ordered.filter((i) => state.failedIds.has(i.id)).length,
        config: state,
        imageCache: state.imageCache,
        imageFetcher,
        setProgress: (text, pct) => {
          state.statusText = text;
          state.progress = pct;
          rerender();
        }
      });
    } catch (error) {
      state.statusIsError = true;
      state.statusText = `批量导出失败：${error.message}`;
    } finally {
      state.running = false;
      state.abortController = null;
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
        onDedupChange: (v) => { state.deduplicate = v; persist(); },
        onWrongOnlyChange: (v) => { state.wrongOnly = v; persist(); },
        onShuffleChange: (v) => { state.shuffle = v; persist(); },
        onHighlightChange: (v) => { state.highlightKeywords = v; persist(); },
        onCompactChange: (v) => { state.compactLayout = v; persist(); },
        onClozeChange: (v) => { state.clozeMode = v; persist(); },
        onFallbackChange: (v) => { state.useFallback = v; persist(); },
        onSelectAll: () => {
          const q = state.searchQuery.trim().toLowerCase();
          const pool = q
            ? state.items.filter((i) => i.exportable && i.title.toLowerCase().includes(q))
            : state.items.filter((i) => i.exportable);
          for (const item of pool) state.selectedIds.add(item.id);
          rerender();
        },
        onClearAll: () => { state.selectedIds.clear(); rerender(); },
        onInvertSelection: () => {
          const q = state.searchQuery.trim().toLowerCase();
          const pool = q
            ? state.items.filter((i) => i.exportable && i.title.toLowerCase().includes(q))
            : state.items.filter((i) => i.exportable);
          for (const item of pool) {
            if (state.selectedIds.has(item.id)) state.selectedIds.delete(item.id);
            else state.selectedIds.add(item.id);
          }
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

  rerender();
  fetchAllWorkListPages(initialContext.workList, {
    onPageProgress: ({ completed, total }) => {
      state.metaText = `正在扫描第 ${completed}/${total} 页…`;
      rerender();
    }
  })
    .then((scanned) => {
      state.items = scanned.items;
      const exportable = state.items.filter((i) => i.exportable);
      state.selectedIds = new Set(exportable.map((i) => i.id));
      state.metaText = `共 ${scanned.totalPages} 页 / ${state.items.length} 份（可导 ${exportable.length} 份）`;
      rerender();
    })
    .catch((err) => {
      state.metaText = `扫描失败：${err.message}`;
      rerender();
    });
}
