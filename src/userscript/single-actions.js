import { exportSingleWorkDocx, exportSingleWorkQuick } from "../shared/single-export-runner.js";

export async function runSingleExport({ initialWork, state, imageFetcher, rerender }) {
  state.running = true;
  state.statusIsError = false;
  state.statusText = "正在准备导出…";
  rerender();
  try {
    const { filteredCount, qualitySuffix = "" } = await exportSingleWorkDocx({
      work: initialWork,
      state,
      imageFetcher,
      onStatus: (text) => {
        state.statusText = text;
        rerender();
      }
    });
    state.statusText = `已开始下载，共 ${filteredCount} 题${qualitySuffix}。`;
  } catch (error) {
    state.statusIsError = true;
    state.statusText = `导出失败：${error.message}`;
  } finally {
    state.running = false;
    rerender();
  }
}

export async function runQuickSingleAction({ kind, initialWork, state, imageFetcher, rerender }) {
  state.statusIsError = false;
  if (kind === "print" || kind === "quiz") state.running = true;
  try {
    state.statusText = await exportSingleWorkQuick({
      kind,
      work: initialWork,
      state,
      imageFetcher,
      onStatus: (text) => {
        state.statusText = text;
        rerender();
      }
    });
  } catch (error) {
    state.statusIsError = true;
    state.statusText = `操作失败：${error.message}`;
  } finally {
    state.running = false;
    rerender();
  }
}
