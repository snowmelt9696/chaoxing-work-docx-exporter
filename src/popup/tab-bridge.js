import { mergeFrameContexts } from "../content/work-list-extractor.js";

const STORAGE_KEY_ANSWER_MODE = "chaoxing_exporter_answer_mode";
export const STORAGE_KEY_BATCH_SEED = "chaoxing_exporter_batch_seed";
const STORAGE_KEY_BATCH_PREFS = "chaoxing_exporter_batch_prefs";
const VALID_ANSWER_MODES = new Set(["inline", "end", "none"]);
const VALID_PACK_MODES = new Set(["merged", "zip", "print", "markdown", "anki"]);

const DEFAULT_BATCH_PREFS = {
  packMode: "merged",
  reverseOrder: false,
  typeScope: "all",
  deduplicate: false,
  wrongOnly: false,
  shuffle: false,
  highlightKeywords: false,
  compactLayout: false,
  clozeMode: false,
  useFallback: false
};

export async function loadSavedAnswerMode() {
  try {
    const saved = await chrome.storage.local.get(STORAGE_KEY_ANSWER_MODE);
    const mode = saved?.[STORAGE_KEY_ANSWER_MODE];
    return VALID_ANSWER_MODES.has(mode) ? mode : "inline";
  } catch {
    return "inline";
  }
}

export async function saveAnswerMode(mode) {
  try {
    await chrome.storage.local.set({ [STORAGE_KEY_ANSWER_MODE]: mode });
  } catch {
    // 忽略存储写入异常
  }
}

export async function loadBatchPreferences() {
  try {
    const saved = await chrome.storage.local.get(STORAGE_KEY_BATCH_PREFS);
    const merged = { ...DEFAULT_BATCH_PREFS, ...(saved?.[STORAGE_KEY_BATCH_PREFS] ?? {}) };
    if (!VALID_PACK_MODES.has(merged.packMode)) merged.packMode = "merged";
    return merged;
  } catch {
    return { ...DEFAULT_BATCH_PREFS };
  }
}

export async function saveBatchPreferences(prefs) {
  try {
    await chrome.storage.local.set({ [STORAGE_KEY_BATCH_PREFS]: prefs });
  } catch {
    // 忽略存储写入异常
  }
}

export async function openBatchExportPage(seed) {
  await chrome.storage.local.set({ [STORAGE_KEY_BATCH_SEED]: seed });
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
