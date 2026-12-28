import { extractPageContext, mergeFrameContexts } from "../content/work-list-extractor.js";

const CHAOXING_HOST_PATTERN = /(?:^|\.)chaoxing\.com$/i;
const MAX_FRAME_DEPTH = 5;

export function hasSameOriginParent(win = window) {
  if (!win || win.self === win.top) return false;
  try {
    const parentLoc = win.parent?.location;
    return Boolean(
      win.parent?.document &&
        parentLoc?.origin === win.location.origin &&
        /^https?:$/i.test(parentLoc.protocol) &&
        CHAOXING_HOST_PATTERN.test(parentLoc.hostname)
    );
  } catch {
    return false;
  }
}

function isHiddenFrame(frame) {
  if (frame.hidden || frame.style?.display === "none") return true;
  try {
    const view = frame.ownerDocument?.defaultView;
    if (view?.getComputedStyle && view.getComputedStyle(frame).display === "none") return true;
  } catch {}
  return false;
}

function collectSameOriginDocs(rootDoc, onFrameDiscovered, depth = 0, out = []) {
  if (!rootDoc || depth > MAX_FRAME_DEPTH) return out;
  out.push(rootDoc);
  const frames = rootDoc.querySelectorAll?.("iframe, frame") ?? [];
  for (const frame of frames) {
    onFrameDiscovered?.(frame);
    if (isHiddenFrame(frame)) continue;
    try {
      const childDoc = frame.contentDocument;
      if (childDoc && childDoc !== rootDoc && childDoc.readyState !== "uninitialized") {
        collectSameOriginDocs(childDoc, onFrameDiscovered, depth + 1, out);
      }
    } catch {
      // 跨源 iframe 交由其自身运行的油猴实例处理
    }
  }
  return out;
}

export function createFrameWatcher(onChange) {
  const watchedFrames = new WeakSet();
  const observedDocs = new WeakSet();
  const frameObservers = new WeakMap();
  const activeObservers = new Set();

  const attachChildDocObserver = (frame) => {
    try {
      const childDoc = frame.contentDocument;
      const body = childDoc?.body;
      if (!childDoc || !body || observedDocs.has(childDoc)) return;
      observedDocs.add(childDoc);
      const prev = frameObservers.get(frame);
      if (prev) {
        prev.disconnect();
        activeObservers.delete(prev);
      }
      if (typeof MutationObserver !== "function") return;
      const obs = new MutationObserver((records) => {
        if (records.some((r) => r.addedNodes.length > 0 || r.removedNodes.length > 0)) onChange();
      });
      obs.observe(body, { childList: true, subtree: true });
      frameObservers.set(frame, obs);
      activeObservers.add(obs);
    } catch {
      // 跨源 iframe 不可访问 contentDocument
    }
  };

  const attachFrameAttrObserver = (frame) => {
    if (typeof MutationObserver !== "function") return;
    const obs = new MutationObserver(() => onChange());
    obs.observe(frame, { attributes: true, attributeFilter: ["style", "hidden", "class", "src"] });
    activeObservers.add(obs);
  };

  return {
    watch(frame) {
      if (!frame || typeof onChange !== "function") return;
      if (!watchedFrames.has(frame)) {
        watchedFrames.add(frame);
        attachFrameAttrObserver(frame);
        frame.addEventListener("load", () => {
          attachChildDocObserver(frame);
          onChange();
        });
      }
      attachChildDocObserver(frame);
    },
    disconnect() {
      for (const obs of activeObservers) obs.disconnect();
      activeObservers.clear();
    }
  };
}

export function detectDeepPageContext(rootDoc = document, onFrameDiscovered = null) {
  const docs = collectSameOriginDocs(rootDoc, onFrameDiscovered);
  const entries = docs.map((doc, idx) => ({
    frameId: idx,
    result: extractPageContext(doc)
  }));

  const merged = mergeFrameContexts(entries);
  if (merged?.mode === "single") {
    return {
      kind: "work",
      pageUrl: rootDoc.location?.href || "",
      courseName: entries[0]?.result?.courseName || "",
      work: merged.work,
      workList: null
    };
  }
  if (merged?.mode === "batch") {
    return {
      kind: "work-list",
      pageUrl: rootDoc.location?.href || "",
      courseName: merged.courseName || entries[0]?.result?.courseName || "",
      work: null,
      workList: merged.workList
    };
  }
  if (merged?.mode === "exam-overview") {
    return {
      kind: "exam-overview",
      pageUrl: rootDoc.location?.href || "",
      courseName: merged.courseName || entries[0]?.result?.courseName || "",
      work: null,
      workList: null,
      examOverview: merged.examOverview
    };
  }
  return entries[0]?.result ?? { kind: "none", pageUrl: "", courseName: "", work: null, workList: null };
}
