import { extractVisibleText } from "./text-utils.js";

const DEFAULT_ORIGIN = "https://mooc1.chaoxing.com";
const MOOC2_HOST_PATTERN = /^mooc2(?:-ans)?\.chaoxing\.com$/i;
const CHAPTER_NODE_SELECTORS = [
  '.chapter_item[onclick*="toOld"]',
  ".chapter_item[data-chapterid]",
  '[onclick*="toOld("]',
  '.units .leveltwo a[href*="studentstudy"]',
  '.cells .ncells a[href*="chapterId="]'
];
const TO_OLD_PATTERN = /toOld\s*\(\s*['"]?(\d+)['"]?\s*,\s*['"]?(\d+)['"]?\s*,\s*['"]?(\d+)['"]?/;
const TAB_INDEX_PATTERN = /changeDisplayContent\s*\(\s*(\d+)\s*,\s*(\d+)/g;
const CARD_COUNT_PATTERN = /<input[^>]*(?:id=["']cardcount["'][^>]*value=["'](\d+)["']|value=["'](\d+)["'][^>]*id=["']cardcount["'])/i;
const DCT_TAB_PATTERN = /id=["']dct(\d+)["']/gi;
const LOCK_STATUS_PATTERN = /未开放|未解锁|已锁定/;

function pickParam(urlObj, root, names) {
  for (const name of names) {
    const fromUrl = urlObj?.searchParams?.get(name);
    if (fromUrl) return fromUrl.trim();
  }
  for (const name of names) {
    const input = root.querySelector?.(`input[id="${name}"], input[name="${name}"]`);
    const val = input?.getAttribute?.("value") || input?.value || "";
    if (val.trim()) return val.trim();
  }
  return "";
}

function resolveOrigin(pageUrl) {
  try {
    const url = new URL(pageUrl || DEFAULT_ORIGIN);
    if (MOOC2_HOST_PATTERN.test(url.hostname)) return DEFAULT_ORIGIN;
    return url.origin;
  } catch {
    return DEFAULT_ORIGIN;
  }
}

export function buildChapterCardsUrl({ origin, courseId, clazzId, chapterId, cpi = "", num = 0 }) {
  const url = new URL("/mooc-ans/knowledge/cards", resolveOrigin(origin));
  url.searchParams.set("clazzid", String(clazzId || ""));
  url.searchParams.set("courseid", String(courseId || ""));
  url.searchParams.set("knowledgeid", String(chapterId || ""));
  url.searchParams.set("num", String(num));
  url.searchParams.set("ut", "s");
  if (cpi) url.searchParams.set("cpi", String(cpi));
  url.searchParams.set("v", "2025-0424-1038-3");
  url.searchParams.set("mooc2", "1");
  return url.href;
}

export function buildChapterStudyAjaxUrl({ origin, courseId, clazzId, chapterId, cpi = "" }) {
  const url = new URL("/mooc-ans/mycourse/studentstudyAjax", resolveOrigin(origin));
  url.searchParams.set("courseId", String(courseId || ""));
  url.searchParams.set("clazzid", String(clazzId || ""));
  url.searchParams.set("chapterId", String(chapterId || ""));
  if (cpi) url.searchParams.set("cpi", String(cpi));
  url.searchParams.set("verificationcode", "");
  url.searchParams.set("mooc2", "1");
  return url.href;
}

function parseChapterNode(node, baseParams) {
  const onclick = node.getAttribute?.("onclick") ?? "";
  const href = node.getAttribute?.("href") ?? "";
  const toOldMatch = onclick.match(TO_OLD_PATTERN);

  let courseId = toOldMatch?.[1] || baseParams.courseId;
  let chapterId = toOldMatch?.[2] || node.getAttribute?.("data-chapterid") || "";
  let clazzId = toOldMatch?.[3] || baseParams.clazzId;

  if (!chapterId && href) {
    try {
      const parsed = new URL(href, baseParams.origin);
      chapterId = parsed.searchParams.get("chapterId") || parsed.searchParams.get("knowledgeid") || "";
      courseId = courseId || parsed.searchParams.get("courseId") || parsed.searchParams.get("courseid") || "";
      clazzId = clazzId || parsed.searchParams.get("clazzid") || parsed.searchParams.get("clazzId") || "";
    } catch {
      // 忽略无效链接
    }
  }
  if (!chapterId || !courseId) return null;

  const numText = extractVisibleText(node.querySelector?.(".catalog_sbar, .posCatalog_sbar"));
  const nameNode = node.querySelector?.(".catalog_name, .posCatalog_name, .chapter_title, a");
  const rawName = (nameNode?.getAttribute?.("title") || extractVisibleText(nameNode) || node.getAttribute?.("title") || extractVisibleText(node)).trim();
  const title = numText && rawName && !rawName.startsWith(numText) ? `${numText} ${rawName}` : rawName || `章节 ${chapterId}`;

  const locked = Boolean(
    node.querySelector?.(".icon_lock, .openlock, .bntHoverTips_lock") ||
      LOCK_STATUS_PATTERN.test(extractVisibleText(node))
  );
  const doneIcon = Boolean(node.querySelector?.(".icon_Completed, .catalog_points_yi, .catalog_jindu_yi"));
  const status = locked ? "未开放" : doneIcon ? "已完成" : "可扫描";

  return {
    id: `ch-${chapterId}`,
    kind: "chapter",
    chapterId,
    courseId,
    clazzId,
    cpi: baseParams.cpi,
    enc: baseParams.enc,
    origin: baseParams.origin,
    title,
    status,
    taskUrl: buildChapterCardsUrl({ origin: baseParams.origin, courseId, clazzId, chapterId, cpi: baseParams.cpi, num: 0 }),
    exportable: !locked
  };
}

export function extractChapterListPage(root = document, options = {}) {
  const pageUrl = options.pageUrl || root.location?.href || root.baseURI || "";
  let urlObj = null;
  try {
    urlObj = pageUrl ? new URL(pageUrl) : null;
  } catch {
    urlObj = null;
  }

  const baseParams = {
    origin: resolveOrigin(pageUrl),
    courseId: pickParam(urlObj, root, ["courseId", "courseid"]),
    clazzId: pickParam(urlObj, root, ["clazzid", "clazzId"]),
    cpi: pickParam(urlObj, root, ["cpi"]),
    enc: pickParam(urlObj, root, ["enc"])
  };

  const nodes = [...root.querySelectorAll(CHAPTER_NODE_SELECTORS.join(","))];
  const seen = new Set();
  const items = [];
  for (const node of nodes) {
    const item = parseChapterNode(node, baseParams);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    items.push(item);
  }
  if (!items.length) return null;

  return {
    listKind: "chapter",
    listUrl: pageUrl,
    currentPage: 1,
    totalPages: 1,
    progressText: "",
    items
  };
}

function parseBalancedObjectAt(source, start) {
  let depth = 0, inString = false, escaped = false;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth += 1;
    else if (ch === "}" && --depth === 0) {
      try { return JSON.parse(source.slice(start, i + 1)); } catch { return null; }
    }
  }
  return null;
}

function extractMArgObject(source) {
  const anchor = /(?:\bmArg|\bAttachmentSetting)\s*=\s*\{/g;
  let fallback = null;
  let match;
  while ((match = anchor.exec(source)) !== null) {
    const parsed = parseBalancedObjectAt(source, match.index + match[0].length - 1);
    if (!parsed) continue;
    if (Array.isArray(parsed.attachments) && parsed.attachments.length > 0) return parsed;
    if (!fallback) fallback = parsed;
  }
  return fallback;
}

function buildChapterWorkApiUrl(att, defaults, origin) {
  const prop = att?.property ?? {};
  const workId = String(prop.workid || att?.workid || "").trim();
  if (!workId) return "";
  const jobId = String(att?.jobid || prop.jobid || prop._jobid || "");
  const enc = String(att?.enc || prop.enc || att?.workenc || prop.workenc || "");
  const url = new URL("/mooc-ans/api/work", resolveOrigin(origin));
  url.searchParams.set("api", "1");
  url.searchParams.set("workId", workId);
  url.searchParams.set("jobid", jobId);
  if (jobId) url.searchParams.set("originJobId", jobId);
  url.searchParams.set("needRedirect", "true");
  url.searchParams.set("skipHeader", "true");
  url.searchParams.set("knowledgeid", String(defaults.knowledgeid || ""));
  if (defaults.ktoken) url.searchParams.set("ktoken", String(defaults.ktoken));
  url.searchParams.set("ut", "s");
  url.searchParams.set("clazzId", String(defaults.clazzId || defaults.clazzid || ""));
  url.searchParams.set("type", "");
  url.searchParams.set("enc", enc);
  if (defaults.utenc) url.searchParams.set("utenc", String(defaults.utenc));
  url.searchParams.set("courseid", String(defaults.courseid || defaults.courseId || ""));
  if (defaults.cpi) url.searchParams.set("cpi", String(defaults.cpi));
  url.searchParams.set("mooc2", "1");
  return url.href;
}

export function parseChapterCardTabCount(ajaxHtml) {
  const html = String(ajaxHtml ?? "");
  const indices = new Set([0]);
  const addRange = (total) => {
    const capped = Math.min(12, Math.max(0, total));
    for (let i = 0; i < capped; i += 1) indices.add(i);
  };

  const countMatch = html.match(CARD_COUNT_PATTERN);
  const cardCount = Number.parseInt(countMatch?.[1] || countMatch?.[2] || "0", 10);
  if (Number.isFinite(cardCount) && cardCount > 0) addRange(cardCount);

  let match;
  TAB_INDEX_PATTERN.lastIndex = 0;
  while ((match = TAB_INDEX_PATTERN.exec(html)) !== null) {
    const idx = Number.parseInt(match[1], 10);
    const total = Number.parseInt(match[2], 10);
    if (Number.isFinite(idx) && idx >= 0 && idx < 12) indices.add(idx);
    if (Number.isFinite(total) && total > 0) addRange(total);
  }

  DCT_TAB_PATTERN.lastIndex = 0;
  while ((match = DCT_TAB_PATTERN.exec(html)) !== null) {
    const dctNum = Number.parseInt(match[1], 10);
    if (Number.isFinite(dctNum) && dctNum >= 1 && dctNum <= 12) indices.add(dctNum - 1);
  }
  return [...indices].sort((a, b) => a - b);
}

export function parseChapterCardWorkUrls(cardHtml, fallbackItem = {}) {
  const html = String(cardHtml ?? "");
  const origin = resolveOrigin(fallbackItem.origin || fallbackItem.taskUrl);
  const mArg = extractMArgObject(html);
  const urls = [];
  const seen = new Set();
  const addUrl = (built) => {
    if (built && !seen.has(built)) {
      seen.add(built);
      urls.push(built);
    }
  };

  if (mArg?.attachments?.length) {
    const defaults = {
      knowledgeid: fallbackItem.chapterId,
      courseid: fallbackItem.courseId,
      clazzId: fallbackItem.clazzId,
      cpi: fallbackItem.cpi,
      ...(mArg.defaults ?? {})
    };
    for (const att of mArg.attachments) {
      const isWork = att?.type === "workid" || att?.property?.module === "work" || Boolean(att?.property?.workid);
      if (isWork) addUrl(buildChapterWorkApiUrl(att, defaults, origin));
    }
  }

  // 兜底：当卡片 HTML 不含 mArg 时，兼容单/双引号 iframe[data] JSON 中的 workid
  if (!urls.length) {
    const iframeDataPattern = /<iframe[^>]*\bdata=(?:"([^"]*workid[^"]*)"|'([^']*workid[^']*)')/gi;
    const fallbackDefaults = {
      knowledgeid: fallbackItem.chapterId,
      courseid: fallbackItem.courseId,
      clazzId: fallbackItem.clazzId,
      cpi: fallbackItem.cpi,
      ...(mArg?.defaults ?? {})
    };
    let m;
    while ((m = iframeDataPattern.exec(html)) !== null) {
      try {
        const raw = (m[1] || m[2] || "").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
        const prop = JSON.parse(raw);
        addUrl(buildChapterWorkApiUrl({ property: prop, jobid: prop.jobid || prop._jobid, enc: prop.enc }, fallbackDefaults, origin));
      } catch {}
    }
  }
  return urls;
}
