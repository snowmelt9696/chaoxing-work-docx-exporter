import { normalizeExportPrefs } from "../shared/export-config.js";

const KEY_PREFS = "cx_docx_us_prefs";
const KEY_COURSE_HINT = "cx_docx_us_course_hint";
const KEY_FAB_BOTTOM = "cx_docx_us_fab_bottom";
const COURSE_HINT_TTL_MS = 10 * 60 * 1000;

function loadStore(key, fallback) {
  try {
    if (typeof GM_getValue === "function") {
      const value = GM_getValue(key, null);
      return value !== null && value !== undefined ? value : fallback;
    }
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveStore(key, value) {
  try {
    if (typeof GM_setValue === "function") {
      GM_setValue(key, value);
    } else {
      localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // 忽略存储写入异常
  }
}

export function loadUserPrefs() {
  return normalizeExportPrefs(loadStore(KEY_PREFS, {}));
}

export function saveUserPrefs(prefs) {
  saveStore(KEY_PREFS, prefs);
}

export function saveCourseNameHint(courseName) {
  if (!courseName) return;
  saveStore(KEY_COURSE_HINT, { courseName, ts: Date.now() });
}

export function loadCourseNameHint() {
  const hint = loadStore(KEY_COURSE_HINT, null);
  if (!hint?.courseName) return "";
  if (Date.now() - Number(hint.ts || 0) > COURSE_HINT_TTL_MS) return "";
  return hint.courseName;
}

export function loadFabBottom() {
  const raw = Number(loadStore(KEY_FAB_BOTTOM, null));
  return Number.isFinite(raw) && raw >= 12 ? raw : null;
}

export function saveFabBottom(bottomPx) {
  if (!Number.isFinite(bottomPx)) return;
  saveStore(KEY_FAB_BOTTOM, Math.round(bottomPx));
}

function buildGmError(prefix, res) {
  const reason = String(res?.error || res?.statusText || "").trim();
  const blocked = /not_whitelisted|permission|denied|connect|whitelist/i.test(reason);
  const message = blocked
    ? `${prefix}：油猴拦截了跨站权限，请更新脚本并在油猴中允许 chaoxing.com`
    : reason
      ? `${prefix}（${reason}）`
      : `${prefix}（请更新脚本或在油猴设置中允许 chaoxing.com 跨站）`;
  const err = new Error(message);
  if (blocked) err.retryable = false;
  return err;
}

export function createUserscriptHtmlFetcher() {
  return (url, signalOrOptions) => {
    const isReqOpts = Boolean(signalOrOptions && typeof signalOrOptions === "object" && !("aborted" in signalOrOptions));
    const signal = isReqOpts ? signalOrOptions.signal : signalOrOptions;
    const method = isReqOpts && signalOrOptions.method ? signalOrOptions.method : "GET";
    const body = isReqOpts ? signalOrOptions.body : undefined;
    const headers = isReqOpts ? signalOrOptions.headers : undefined;
    const sameOrigin = (() => {
      try {
        return typeof location !== "undefined" && new URL(url, location.href).origin === location.origin;
      } catch {
        return true;
      }
    })();

    if (typeof GM_xmlhttpRequest !== "function" || sameOrigin) {
      const controller = new AbortController();
      const onAbort = () => controller.abort();
      signal?.addEventListener("abort", onAbort, { once: true });
      const timer = setTimeout(() => controller.abort(), 15000);
      return fetch(url, {
        method,
        ...(body !== undefined ? { body } : {}),
        ...(headers ? { headers } : {}),
        credentials: "include",
        redirect: "follow",
        signal: controller.signal
      })
        .then(async (res) => {
          if (!res.ok) {
            const err = new Error(`HTTP ${res.status}`);
            err.status = res.status;
            throw err;
          }
          return { html: await res.text(), finalUrl: res.url || url };
        })
        .catch((err) => {
          if (signal?.aborted) {
            const abortErr = new Error("已取消");
            abortErr.name = "AbortError";
            throw abortErr;
          }
          if (controller.signal.aborted) throw new Error("请求超时");
          throw err;
        })
        .finally(() => {
          clearTimeout(timer);
          signal?.removeEventListener("abort", onAbort);
        });
    }

    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        const abortErr = new Error("已取消");
        abortErr.name = "AbortError";
        reject(abortErr);
        return;
      }
      let settled = false;
      let req = null;
      const done = (fn, val) => {
        if (settled) return;
        settled = true;
        signal?.removeEventListener("abort", onAbort);
        fn(val);
      };
      const onAbort = () => {
        try { req?.abort?.(); } catch {}
        const abortErr = new Error("已取消");
        abortErr.name = "AbortError";
        done(reject, abortErr);
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      req = GM_xmlhttpRequest({
        method,
        url,
        ...(body !== undefined ? { data: body } : {}),
        ...(headers ? { headers } : {}),
        timeout: 15000,
        anonymous: false,
        onload: (res) => {
          if (res.status < 200 || res.status >= 300) {
            const err = new Error(`HTTP ${res.status}`);
            err.status = res.status;
            done(reject, err);
            return;
          }
          done(resolve, { html: res.responseText ?? "", finalUrl: res.finalUrl || url });
        },
        onerror: (res) => done(reject, buildGmError("跨站请求失败", res)),
        ontimeout: () => done(reject, new Error("请求超时"))
      });
    });
  };
}

export function createUserscriptImageFetcher() {
  return async (url) => {
    if (typeof GM_xmlhttpRequest === "function") {
      return new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
          method: "GET",
          url,
          responseType: "arraybuffer",
          timeout: 15000,
          anonymous: false,
          onload: (res) => {
            if (res.status < 200 || res.status >= 300 || !res.response) {
              reject(new Error(`HTTP ${res.status}`));
              return;
            }
            const bytes = new Uint8Array(res.response);
            const mimeMatch = (res.responseHeaders ?? "").match(/content-type:\s*([^\r\n;]+)/i);
            const mimeType = mimeMatch?.[1]?.trim() || "";
            resolve({ bytes, mimeType, blob: new Blob([bytes], { type: mimeType }) });
          },
          onerror: (res) => reject(buildGmError("图片请求失败", res)),
          ontimeout: () => reject(new Error("图片请求超时"))
        });
      });
    }

    const response = await fetch(url, { credentials: "include" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = await response.blob();
    return { bytes: new Uint8Array(await blob.arrayBuffer()), mimeType: blob.type || "", blob };
  };
}
