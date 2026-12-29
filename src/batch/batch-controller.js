import { saveWorkCheckpoint } from "../shared/batch-checkpoint.js";
import { generateBatchExport } from "./batch-export-runner.js";
import { runBatchFetch } from "./batch-fetcher.js";

function getFilteredExportableItems(items, keyword = "") {
  const filter = keyword.trim().toLowerCase();
  return items.filter(
    (item) => item.exportable && !item.isExpired && (!filter || item.title.toLowerCase().includes(filter))
  );
}

export function selectFilteredExportable(items, selectedIds, keyword = "") {
  for (const item of getFilteredExportableItems(items, keyword)) {
    selectedIds.add(item.id);
  }
}

export function invertFilteredExportable(items, selectedIds, keyword = "") {
  for (const item of getFilteredExportableItems(items, keyword)) {
    if (selectedIds.has(item.id)) selectedIds.delete(item.id);
    else selectedIds.add(item.id);
  }
}

export async function executeBatchExportFlow({
  orderedSelected,
  onlyFailed = false,
  state,
  htmlFetcher = null,
  imageFetcher = null,
  formatDoneSummary,
  onStart,
  onRowStatus,
  onProgress
}) {
  const targetsToFetch = onlyFailed
    ? orderedSelected.filter((item) => state.failedIds.has(item.id))
    : orderedSelected.filter((item) => !state.workCache.has(item.id));

  if (!orderedSelected.length || state.running) return { ran: false };
  if (onlyFailed && !targetsToFetch.length) return { ran: false };

  state.running = true;
  state.abortController = new AbortController();
  const { signal } = state.abortController;
  for (const item of targetsToFetch) state.rowStatus.set(item.id, { text: "排队中…", tone: "" });
  onStart?.();

  try {
    let skippedCount = 0;
    if (targetsToFetch.length > 0) {
      let finished = 0;
      await runBatchFetch(targetsToFetch, {
        ...(htmlFetcher ? { fetcher: htmlFetcher } : {}),
        signal,
        onItemUpdate: ({ item, status, work, error }) => {
          if (status === "loading") {
            onRowStatus(item.id, "抓取中…", "loading");
            return;
          }
          finished += 1;
          if (status === "done" && work) {
            state.workCache.set(item.id, work);
            saveWorkCheckpoint(state.listKind, item.id, work);
            state.failedIds.delete(item.id);
            onRowStatus(item.id, formatDoneSummary(work), "done");
          } else if (status === "skipped") {
            skippedCount += 1;
            state.failedIds.delete(item.id);
            onRowStatus(item.id, error || "无测验", "");
          } else {
            state.failedIds.add(item.id);
            onRowStatus(item.id, error || "拉取失败", "error");
          }
          onProgress(
            `正在抓取 ${finished}/${targetsToFetch.length}：${item.title}`,
            (finished / targetsToFetch.length) * 70
          );
        }
      });
    }

    if (signal.aborted) {
      onProgress("已手动停止任务（已成功抓取的结果已缓存）。", 0);
      return { ran: true, aborted: true };
    }

    const readyWorks = orderedSelected.map((item) => state.workCache.get(item.id)).filter(Boolean);
    if (!readyWorks.length) {
      const onlySkipped = skippedCount > 0 && state.failedIds.size === 0;
      const emptyMsg = onlySkipped
        ? `所选 ${skippedCount} 个项目均为纯视频/无测验，未发现可导出题目。`
        : "未能提取到任何可导出的题目，请检查学习通登录状态后重试。";
      onProgress(emptyMsg, 0, !onlySkipped);
      return { ran: true, empty: true };
    }

    await generateBatchExport({
      works: readyWorks,
      failedCount: orderedSelected.filter((item) => state.failedIds.has(item.id)).length,
      config: state,
      imageCache: state.imageCache,
      imageFetcher,
      setProgress: (text, pct) => onProgress(text, pct)
    });
    return { ran: true, completed: true };
  } finally {
    state.running = false;
    state.abortController = null;
  }
}
