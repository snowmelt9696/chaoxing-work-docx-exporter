const KEY_PREFS = "cx_docx_us_prefs";
const KEY_COURSE_HINT = "cx_docx_us_course_hint";
const KEY_FAB_BOTTOM = "cx_docx_us_fab_bottom";
const COURSE_HINT_TTL_MS = 10 * 60 * 1000;

export function loadStore(key, fallback) {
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

export function saveStore(key, value) {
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

const VALID_PACK_MODES = new Set(["merged", "zip", "print", "markdown", "anki"]);

export function loadUserPrefs() {
  const merged = {
    answerMode: "inline",
    packMode: "merged",
    reverseOrder: false,
    typeScope: "all",
    deduplicate: false,
    wrongOnly: false,
    shuffle: false,
    highlightKeywords: false,
    compactLayout: false,
    clozeMode: false,
    useFallback: false,
    ...loadStore(KEY_PREFS, {})
  };
  if (!VALID_PACK_MODES.has(merged.packMode)) merged.packMode = "merged";
  return merged;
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
          onerror: () => reject(new Error("图片请求失败")),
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
