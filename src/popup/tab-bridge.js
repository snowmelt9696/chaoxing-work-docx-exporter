import { mergeFrameContexts } from "../content/work-list-extractor.js";
import { saveBatchSeed } from "../shared/extension-storage.js";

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

export function createFrameHtmlFetcher(tabId, frameId) {
  return async (url, requestOptions = null) => {
    const reqInit = requestOptions && typeof requestOptions === "object" && !("aborted" in requestOptions)
      ? { method: requestOptions.method || "GET", body: requestOptions.body ?? undefined, headers: requestOptions.headers ?? undefined }
      : { method: "GET" };
    const [entry] = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [frameId] },
      args: [url, reqInit],
      func: async (targetUrl, init) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15000);
        try {
          const response = await fetch(targetUrl, {
            method: init?.method || "GET",
            ...(init?.body !== undefined ? { body: init.body } : {}),
            ...(init?.headers ? { headers: init.headers } : {}),
            credentials: "include",
            redirect: "follow",
            signal: controller.signal
          });
          if (!response.ok) return { error: `HTTP ${response.status}`, status: response.status };
          return { html: await response.text(), finalUrl: response.url || targetUrl };
        } catch (err) {
          return { error: err?.message || "拉取失败" };
        } finally {
          clearTimeout(timer);
        }
      }
    });
    const res = entry?.result;
    if (!res || res.error) {
      const err = new Error(res?.error || "拉取失败");
      if (res?.status) err.status = res.status;
      throw err;
    }
    return res;
  };
}

export function createFrameImageFetcher(tabId, frameId) {
  return async (url) => {
    const [entry] = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [frameId] },
      args: [url],
      func: async (targetUrl) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        try {
          const response = await fetch(targetUrl, { credentials: "include", signal: controller.signal });
          if (!response.ok) return null;
          const blob = await response.blob();
          if (blob.size > 10 * 1024 * 1024) return null;
          const bytes = new Uint8Array(await blob.arrayBuffer());
          let binary = "";
          const chunkSize = 0x8000;
          for (let i = 0; i < bytes.length; i += chunkSize) {
            binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
          }
          return { base64: btoa(binary), mimeType: blob.type || "" };
        } catch {
          return null;
        } finally {
          clearTimeout(timer);
        }
      }
    });

    if (!entry?.result?.base64) return null;
    const bytes = base64ToBytes(entry.result.base64);
    const mimeType = entry.result.mimeType;
    return { bytes, mimeType, blob: new Blob([bytes], { type: mimeType }) };
  };
}
