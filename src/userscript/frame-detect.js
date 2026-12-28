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

function collectSameOriginDocs(rootDoc, onFrameDiscovered, depth = 0, out = []) {
  if (!rootDoc || depth > MAX_FRAME_DEPTH) return out;
  out.push(rootDoc);
  const frames = rootDoc.querySelectorAll?.("iframe, frame") ?? [];
  for (const frame of frames) {
    onFrameDiscovered?.(frame);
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
