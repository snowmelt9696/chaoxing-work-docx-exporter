import { exportSingleWorkDocx, exportSingleWorkQuick } from "../shared/single-export-runner.js";
import { createFrameImageFetcher } from "./tab-bridge.js";

export async function runPopupDocxExport({ state, setStatus }) {
  const frameFetcher = createFrameImageFetcher(state.activeTabId, state.activeFrameId);
  return exportSingleWorkDocx({
    work: state.work,
    state,
    frameFetcher,
    onStatus: setStatus
  });
}

export async function runPopupQuickExport({ kind, state, setStatus }) {
  const frameFetcher = createFrameImageFetcher(state.activeTabId, state.activeFrameId);
  const message = await exportSingleWorkQuick({
    kind,
    work: state.work,
    state,
    frameFetcher,
    onStatus: setStatus
  });
  setStatus(message);
}
