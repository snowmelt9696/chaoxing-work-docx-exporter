import { findExamFollowupUrls } from "../content/exam-list-utils.js";
import { extractWork } from "../content/extractor.js";
import { buildWorkListPageUrl, extractWorkListPage } from "../content/work-list-extractor.js";
import { isGenericWorkTitle } from "../shared/export-config.js";
import { fetchSingleChapterDetail } from "./chapter-fetcher.js";

const DEFAULT_CONCURRENCY = 3;
const DEFAULT_DELAY_MS = 100;
const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_RETRY_BASE_MS = 500;
const MAX_LIST_PAGES = 30;
const LOGIN_REDIRECT_PATTERN = /passport2\.chaoxing\.com|\/login\b|\/v8\/login/i;
const CAPTCHA_BODY_PATTERN = /(?:请输入验证码|滑动验证|安全验证|操作过于频繁|访问过于频繁|cx_captcha|verifyCode|antispider)/i;
const LOGIN_BODY_PATTERN = /(?:passport2\.chaoxing\.com\/login|id=["']loginBtn["']|用户登录<\/title>)/i;
const VALID_CONTENT_SIGNAL = /(?:questionLi|TiMu|mArg\s*=|workid|mark_name|Cy_TItle)/i;

export function detectBlockedPageError(html = "", finalUrl = "") {
  if (LOGIN_REDIRECT_PATTERN.test(finalUrl)) return "登录已过期，请刷新学习通页面后重试";
  const text = String(html ?? "");
  if (!text || VALID_CONTENT_SIGNAL.test(text)) return "";
  if (LOGIN_BODY_PATTERN.test(text)) return "登录已过期，请刷新学习通页面后重试";
  if (CAPTCHA_BODY_PATTERN.test(text)) return "触发学习通安全验证/频控，请先在网页完成验证后重试";
  return "";
}

function sleep(ms) {
  return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
}

function isRetryableError(error) {
  if (!error) return false;
  if (error.name === "AbortError" || error.retryable === false) return false;
  const status = Number(error.status || 0);
  if (status === 429 || status >= 500) return true;
  if (status >= 400 && status < 500) return false;
  return true;
}

async function fetchWithTimeout(url, callerSignal, timeoutMs) {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  callerSignal?.addEventListener("abort", onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(new Error("请求超时")), timeoutMs);

  try {
    const response = await fetch(url, {
      credentials: "include",
      redirect: "follow",
      signal: controller.signal
    });
    if (!response.ok) {
      const err = new Error(`HTTP ${response.status}`);
      err.status = response.status;
      throw err;
    }
    return { html: await response.text(), finalUrl: response.url || url };
  } catch (error) {
    if (callerSignal?.aborted) {
      const abortErr = new Error("已取消");
      abortErr.name = "AbortError";
      throw abortErr;
    }
    if (controller.signal.aborted && !callerSignal?.aborted) {
      throw new Error("请求超时");
    }
    throw error;
  } finally {
    clearTimeout(timer);
    callerSignal?.removeEventListener("abort", onAbort);
  }
}

async function fetchWithRetry(fetcher, url, options) {
  const { signal = null, maxRetries = DEFAULT_MAX_RETRIES, retryBaseMs = DEFAULT_RETRY_BASE_MS } = options;
  let lastError = null;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    if (signal?.aborted) {
      const abortErr = new Error("已取消");
      abortErr.name = "AbortError";
      throw abortErr;
    }
    try {
      return await fetcher(url, signal);
    } catch (error) {
      lastError = error;
      if (attempt >= maxRetries || !isRetryableError(error)) throw error;
      await sleep(retryBaseMs * (attempt + 1));
    }
  }
  throw lastError;
}

function defaultHtmlFetcher(url, signal) {
  return fetchWithTimeout(url, signal, DEFAULT_TIMEOUT_MS);
}

function defaultHtmlParser(html) {
  return new DOMParser().parseFromString(html, "text/html");
}

function mergeOrderedPageItems(pageMap, totalPages) {
  const merged = [];
  const seen = new Set();

  for (let page = 1; page <= totalPages; page += 1) {
    for (const item of pageMap.get(page) ?? []) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

export async function fetchAllWorkListPages(seed, options = {}) {
  const {
    fetcher = defaultHtmlFetcher,
    parseHtml = defaultHtmlParser,
    delayMs = DEFAULT_DELAY_MS,
    maxRetries = DEFAULT_MAX_RETRIES,
    retryBaseMs = DEFAULT_RETRY_BASE_MS,
    onPageProgress = null,
    signal = null
  } = options;

  const pageMap = new Map();
  const initialPage = seed.currentPage || 1;
  let totalPages = Math.min(MAX_LIST_PAGES, Math.max(1, seed.totalPages || 1));
  pageMap.set(initialPage, seed.items ?? []);

  onPageProgress?.({ completed: 1, total: totalPages });

  const failedPages = [];
  for (let page = 1; page <= totalPages; page += 1) {
    if (signal?.aborted) throw new Error("已取消扫描");
    if (pageMap.has(page)) continue;

    const pageUrl = buildWorkListPageUrl(seed.listUrl, page);
    if (!pageUrl) continue;

    await sleep(delayMs);
    let pageRes;
    try {
      pageRes = await fetchWithRetry(fetcher, pageUrl, {
        signal,
        maxRetries,
        retryBaseMs
      });
    } catch (error) {
      if (signal?.aborted || error?.name === "AbortError") throw error;
      failedPages.push(page);
      continue;
    }
    const doc = parseHtml(pageRes.html, pageRes.finalUrl);
    const parsed = extractWorkListPage(doc, { pageUrl: pageRes.finalUrl });

    if (!parsed?.items?.length) break;
    pageMap.set(page, parsed.items);
    if (parsed.totalPages > totalPages) {
      totalPages = Math.min(MAX_LIST_PAGES, parsed.totalPages);
    }
    onPageProgress?.({ completed: pageMap.size, total: totalPages });
  }

  return {
    totalPages,
    items: mergeOrderedPageItems(pageMap, totalPages),
    ...(failedPages.length ? { failedPages } : {})
  };
}

export async function fetchSingleWorkDetail(item, options = {}) {
  const {
    fetcher = defaultHtmlFetcher,
    parseHtml = defaultHtmlParser,
    maxRetries = DEFAULT_MAX_RETRIES,
    retryBaseMs = DEFAULT_RETRY_BASE_MS,
    signal = null
  } = options;

  try {
    if (item.kind === "chapter") {
      return await fetchSingleChapterDetail(item, {
        fetchRetry: (url, opts) => fetchWithRetry(fetcher, url, opts),
        detectBlocked: detectBlockedPageError,
        parseHtml,
        maxRetries,
        retryBaseMs,
        signal
      });
    }
    const fetchOpts = { signal, maxRetries, retryBaseMs };
    let { html, finalUrl } = await fetchWithRetry(fetcher, item.taskUrl, fetchOpts);
    const blockedError = detectBlockedPageError(html, finalUrl);
    if (blockedError) return { ok: false, work: null, error: blockedError };

    let doc = parseHtml(html, finalUrl);
    let work = extractWork(doc, { baseUrl: finalUrl });

    if (!work.questions.length) {
      for (const nextUrl of findExamFollowupUrls(doc, finalUrl)) {
        const nextRes = await fetchWithRetry(fetcher, nextUrl, fetchOpts);
        const nextBlocked = detectBlockedPageError(nextRes.html, nextRes.finalUrl);
        if (nextBlocked) return { ok: false, work: null, error: nextBlocked };
        doc = parseHtml(nextRes.html, nextRes.finalUrl);
        work = extractWork(doc, { baseUrl: nextRes.finalUrl });
        if (work.questions.length) break;
      }
    }

    if (!work.questions.length) return { ok: false, work: null, error: "页面无可导出题目（可能未公布或需要登录）" };
    if (isGenericWorkTitle(work.documentTitle)) work.documentTitle = item.title;
    return { ok: true, work, error: "" };
  } catch (error) {
    return { ok: false, work: null, error: error?.message || "拉取失败" };
  }
}

const AUTH_OR_CAPTCHA_ERROR_PATTERN = /登录已过期|安全验证|频控/;

export async function runBatchFetch(items, options = {}) {
  const {
    fetcher = defaultHtmlFetcher,
    parseHtml = defaultHtmlParser,
    concurrency = DEFAULT_CONCURRENCY,
    delayMs = DEFAULT_DELAY_MS,
    maxRetries = DEFAULT_MAX_RETRIES,
    retryBaseMs = DEFAULT_RETRY_BASE_MS,
    signal = null,
    onItemUpdate = null
  } = options;

  const results = new Array(items.length);
  let cursor = 0;
  let currentDelay = Math.max(0, delayMs);
  let circuitBreakError = "";

  async function worker() {
    while (cursor < items.length) {
      if (signal?.aborted) return;
      const index = cursor;
      cursor += 1;
      const item = items[index];

      if (circuitBreakError) {
        const outcome = { ok: false, work: null, error: circuitBreakError };
        results[index] = { item, ...outcome };
        onItemUpdate?.({ index, item, status: "error", work: null, error: circuitBreakError });
        continue;
      }

      onItemUpdate?.({ index, item, status: "loading" });
      const outcome = await fetchSingleWorkDetail(item, {
        fetcher,
        parseHtml,
        maxRetries,
        retryBaseMs,
        signal
      });
      results[index] = { item, ...outcome };

      if (!outcome.ok && AUTH_OR_CAPTCHA_ERROR_PATTERN.test(outcome.error || "")) {
        circuitBreakError = outcome.error;
      } else if (!outcome.ok && /HTTP (?:429|5\d\d)|超时/.test(outcome.error || "")) {
        currentDelay = Math.min(2000, Math.max(400, currentDelay * 2 || 400));
      } else if (outcome.ok && currentDelay > delayMs) {
        currentDelay = Math.max(delayMs, Math.floor(currentDelay * 0.75));
      }

      onItemUpdate?.({
        index,
        item,
        status: outcome.ok ? (outcome.skipped ? "skipped" : "done") : "error",
        work: outcome.work,
        error: outcome.error
      });

      if (cursor < items.length && !signal?.aborted && !circuitBreakError && currentDelay > 0) {
        await sleep(currentDelay);
      }
    }
  }

  const workerCount = Math.min(concurrency, Math.max(1, items.length));
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results.filter(Boolean);
}
