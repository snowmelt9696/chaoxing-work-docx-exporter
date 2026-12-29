import { detectImageTypeFromBytes, readImageDimensions, scaleDimensions } from "./image-dimensions.js";

const DEFAULT_CONCURRENCY = 4;
const IMAGE_FETCH_TIMEOUT_MS = 12_000;
const IMAGE_RETRY_DELAY_MS = 200;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const BASE64_CHUNK_SIZE = 0x8000;
const DATA_IMAGE_URI_PATTERN = /^data:(image\/(?:png|jpeg|jpg|gif|webp|bmp));base64,([\s\S]+)$/i;
const SAFE_IMAGE_SRC_PATTERN = /^(?:https?:\/\/|data:image\/(?:png|jpeg|jpg|gif|webp|bmp);base64,)/i;
const MIME_BY_TYPE = {
  png: "image/png",
  jpg: "image/jpeg",
  gif: "image/gif",
  bmp: "image/bmp",
  webp: "image/webp"
};

function bytesToBase64(bytes) {
  if (typeof Buffer === "function") {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("base64");
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i += BASE64_CHUNK_SIZE) {
    binary += String.fromCharCode(...bytes.subarray(i, i + BASE64_CHUNK_SIZE));
  }
  return btoa(binary);
}

export function imageEntryToDataUrl(entry) {
  if (!entry?.data?.length) return "";
  if (entry._dataUrl) return entry._dataUrl;
  const mime = MIME_BY_TYPE[entry.type] || "image/png";
  entry._dataUrl = `data:${mime};base64,${bytesToBase64(entry.data)}`;
  return entry._dataUrl;
}

export function resolveImageSrc(src, imageMap) {
  if (!src) return "";
  const entry = imageMap?.get?.(src);
  if (entry) return imageEntryToDataUrl(entry) || (SAFE_IMAGE_SRC_PATTERN.test(src) ? src : "");
  return SAFE_IMAGE_SRC_PATTERN.test(src) ? src : "";
}

async function transcodeBlobToPng(blob) {
  if (typeof createImageBitmap !== "function" || typeof document === "undefined") {
    return null;
  }
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0);

    const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!pngBlob) return null;
    return {
      bytes: new Uint8Array(await pngBlob.arrayBuffer()),
      type: "png",
      width: bitmap.width,
      height: bitmap.height
    };
  } finally {
    bitmap.close();
  }
}

async function defaultFetcher(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), IMAGE_FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, { credentials: "include", signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const contentLength = Number(response.headers.get("content-length") || 0);
    if (contentLength > MAX_IMAGE_BYTES) throw new Error("图片过大已跳过");
    const blob = await response.blob();
    if (blob.size > MAX_IMAGE_BYTES) throw new Error("图片过大已跳过");
    return {
      bytes: new Uint8Array(await blob.arrayBuffer()),
      mimeType: blob.type || response.headers.get("content-type") || "",
      blob
    };
  } finally {
    clearTimeout(timer);
  }
}

function decodeInlineDataImage(src) {
  const match = String(src ?? "").match(DATA_IMAGE_URI_PATTERN);
  if (!match) return null;
  const mimeType = match[1].toLowerCase();
  const b64 = match[2].replace(/\s+/g, "");
  if (b64.length * 0.75 > MAX_IMAGE_BYTES) return null;
  try {
    let bytes;
    if (typeof Buffer === "function") {
      bytes = new Uint8Array(Buffer.from(b64, "base64"));
    } else {
      const bin = atob(b64);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    }
    if (!bytes.byteLength || bytes.byteLength > MAX_IMAGE_BYTES) return null;
    const blob = typeof Blob === "function" ? new Blob([bytes], { type: mimeType }) : null;
    return { bytes, mimeType, blob };
  } catch {
    return null;
  }
}

async function fetchImageWithRetry(src, fetcher, frameFetcher, retryDelayMs) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetcher(src);
      if (res?.bytes?.length) return res;
    } catch {
      if (attempt === 0 && retryDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      }
    }
  }
  if (!frameFetcher) return null;
  try {
    return await frameFetcher(src);
  } catch {
    return null;
  }
}

async function resolveSingleImage(meta, fetcher, frameFetcher, retryDelayMs) {
  const fetched = DATA_IMAGE_URI_PATTERN.test(meta.src)
    ? decodeInlineDataImage(meta.src)
    : await fetchImageWithRetry(meta.src, fetcher, frameFetcher, retryDelayMs);
  if (!fetched?.bytes?.length || fetched.bytes.byteLength > MAX_IMAGE_BYTES) return null;

  let bytes = fetched.bytes;
  let type = detectImageTypeFromBytes(bytes);
  let dims = readImageDimensions(bytes, type);

  // Word OOXML 不直接兼容 WebP，浏览器内自动转码为 PNG，同时离线保留准确原始尺寸
  if ((!type || type === "webp") && fetched.blob) {
    const transcoded = await transcodeBlobToPng(fetched.blob).catch(() => null);
    if (transcoded) {
      bytes = transcoded.bytes;
      type = transcoded.type;
      dims = dims || { width: transcoded.width, height: transcoded.height };
    } else if (!type) {
      return null;
    }
  }
  if (!type || type === "webp") return null;

  const scaled = scaleDimensions(dims?.width || meta.width, dims?.height || meta.height);
  return { data: bytes, type, width: scaled.width, height: scaled.height };
}

function collectUniqueImages(work) {
  const unique = new Map();
  for (const question of work?.questions ?? []) {
    for (const img of question.sharedContext?.images ?? []) {
      if (img?.src && !unique.has(img.src)) unique.set(img.src, img);
    }
    for (const img of question.titleImages ?? []) {
      if (img?.src && !unique.has(img.src)) unique.set(img.src, img);
    }
    for (const item of question.optionItems ?? []) {
      for (const img of item.images ?? []) {
        if (img?.src && !unique.has(img.src)) unique.set(img.src, img);
      }
    }
  }
  return [...unique.values()];
}

export async function loadWorkImages(work, options = {}) {
  const {
    fetcher = defaultFetcher,
    frameFetcher = null,
    onProgress = null,
    concurrency = DEFAULT_CONCURRENCY,
    retryDelayMs = IMAGE_RETRY_DELAY_MS
  } = options;

  const targets = collectUniqueImages(work);
  const imageMap = new Map();
  if (!targets.length) return { imageMap, loadedCount: 0, failedCount: 0 };

  let cursor = 0;
  let completed = 0;
  let loadedCount = 0;
  let failedCount = 0;

  async function worker() {
    while (cursor < targets.length) {
      const target = targets[cursor];
      cursor += 1;
      const resolved = await resolveSingleImage(target, fetcher, frameFetcher, retryDelayMs);
      if (resolved) {
        imageMap.set(target.src, resolved);
        loadedCount += 1;
      } else {
        failedCount += 1;
      }
      completed += 1;
      onProgress?.({ completed, total: targets.length, loadedCount, failedCount });
    }
  }

  const workerCount = Math.min(concurrency, targets.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return { imageMap, loadedCount, failedCount };
}
