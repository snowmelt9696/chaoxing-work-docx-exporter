import { mergeFrameContexts } from "../content/work-list-extractor.js";
import {
  STORAGE_KEY_BATCH_SEED,
  loadBatchPreferences,
  loadSavedAnswerMode,
  saveAnswerMode,
  saveBatchPreferences,
  saveBatchSeed
} from "../shared/extension-storage.js";

export {
  STORAGE_KEY_BATCH_SEED,
  loadBatchPreferences,
  loadSavedAnswerMode,
  saveAnswerMode,
  saveBatchPreferences
};

export async function openBatchExportPage(seed) {
  await saveBatchSeed(seed);
  await chrome.tabs.create({ url: chrome.runtime.getURL("batch/batch.html") });
}

export async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab;
}

export async function extractFromTab(tabId) {
  await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    files: ["extractor-frame.js"]
  });

  const results = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    func: () =>
      typeof globalThis.__CHAOXING_EXTRACT_PAGE__ === "function"
        ? globalThis.__CHAOXING_EXTRACT_PAGE__()
        : null
  });

  return mergeFrameContexts(results);
}

function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function createFrameImageFetcher(tabId, frameId) {
  return async (url) => {
    const [entry] = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [frameId] },
      args: [url],
      func: async (targetUrl) => {
        const response = await fetch(targetUrl, { credentials: "include" });
        if (!response.ok) return null;
        const blob = await response.blob();
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let binary = "";
        const chunkSize = 0x8000;
        for (let i = 0; i < bytes.length; i += chunkSize) {
          binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
        }
        return { base64: btoa(binary), mimeType: blob.type || "" };
      }
    });

    if (!entry?.result?.base64) return null;
    const bytes = base64ToBytes(entry.result.base64);
    const mimeType = entry.result.mimeType;
    return { bytes, mimeType, blob: new Blob([bytes], { type: mimeType }) };
  };
}
