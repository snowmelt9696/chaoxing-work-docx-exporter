import { extractChapterListPage } from "./chapter-extractor.js";
import { buildExamOnclickTask, collectListPageParams, extractExamOverviewPage } from "./exam-list-utils.js";
import { extractWork } from "./extractor.js";
import { extractVisibleText } from "./text-utils.js";

const COURSE_NAME_SELECTORS = [
  "dl.classDl > dd.textHidden.colorDeep",
  "dl.classDl dd[title]",
  ".course-title",
  ".courseName"
];

const LIST_ITEM_SELECTORS = [
  "div.bottomList ul > li[data]",
  "div.bottomList ul > li[role='link']",
  ".bottomList ul > li[data]",
  ".bottomList ul > li",
  ".workList > li",
  ".examList > li",
  "ul.list > li[data]"
];

const DEFAULT_ORIGIN = "https://mooc1.chaoxing.com/";
const GENERIC_COURSE_TITLES = new Set([
  "作业列表",
  "考试列表",
  "作业",
  "考试",
  "我的作业",
  "我的考试",
  "作业详情",
  "查看详情",
  "考试详情",
  "学习通",
  "超星学习通"
]);
const COMPLETED_STATUS_PATTERN = /已完成|已交|已提交|已批阅|待批阅|查看/;
const UNCOMPLETED_STATUS_PATTERN = /未交|未开始|未完成|待做|缺考/;
const EXPIRED_STATUS_PATTERN = /已过期/;
const DIRECT_VIEW_URL_PATTERN = /reVersionPaperMarkContentNew|\/work\/view|\/exam\/test\/look|\/exam\/lookPaper/i;
const ONCLICK_URL_PATTERN = /['"](https?:\/\/[^'"]+|\/[^'"]*(?:work|exam)[^'"]*)['"]/i;

function resolveUrl(rawUrl, baseUrl) {
  const trimmed = String(rawUrl ?? "").trim();
  if (!trimmed || /^(?:javascript|vbscript|data|file):/i.test(trimmed)) return "";
  try {
    const parsed = new URL(trimmed, baseUrl || DEFAULT_ORIGIN);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : "";
  } catch {
    return "";
  }
}

function parseQueryParam(url, name) {
  try {
    return new URL(url).searchParams.get(name) ?? "";
  } catch {
    return "";
  }
}

export function extractCourseName(root = document) {
  for (const selector of COURSE_NAME_SELECTORS) {
    const node = root.querySelector?.(selector);
    if (!node) continue;
    const text = (node.getAttribute?.("title") || extractVisibleText(node)).trim();
    if (text) return text;
  }
  const titleText = (root.title ?? "").replace(/\s*[-_|].*$/, "").trim();
  return titleText && !GENERIC_COURSE_TITLES.has(titleText) ? titleText : "";
}

function extractItemTask(li, baseUrl, pageParams) {
  const fromData = resolveUrl(li.getAttribute("data"), baseUrl);
  if (fromData) return { taskUrl: fromData };

  const anchor = li.querySelector(
    'a[href*="reVersionPaperMarkContentNew"], a[href*="/work/task"], a[href*="/work/view"], a[href*="/exam/"]'
  );
  const fromHref = resolveUrl(anchor?.getAttribute("href"), baseUrl);
  if (fromHref) return { taskUrl: fromHref };

  const onclick =
    li.getAttribute("onclick") ||
    li.querySelector("[onclick]")?.getAttribute("onclick") ||
    anchor?.getAttribute("onclick") ||
    "";
  const examTask = buildExamOnclickTask(onclick, baseUrl, pageParams);
  if (examTask) return examTask;

  const match = onclick.match(ONCLICK_URL_PATTERN);
  return match ? { taskUrl: resolveUrl(match[1], baseUrl) } : null;
}

function parseListItem(li, baseUrl, pageParams) {
  const extracted = extractItemTask(li, baseUrl, pageParams);
  if (!extracted?.taskUrl) return null;
  const { taskUrl } = extracted;

  const titleNode = li.querySelector("p.overHidden2, .overHidden2, .tit, .title");
  const statusNode = li.querySelector("p.status, .status, .status_text");
  const title =
    extractVisibleText(titleNode) || (li.getAttribute("aria-label") ?? "").split(";")[0].trim();
  const status = extractVisibleText(statusNode) || "未知状态";
  const workId =
    extracted.id ||
    parseQueryParam(taskUrl, "workId") ||
    parseQueryParam(taskUrl, "examId") ||
    parseQueryParam(taskUrl, "examRelationId") ||
    parseQueryParam(taskUrl, "id") ||
    taskUrl;
  const answerId = extracted.answerId ?? (parseQueryParam(taskUrl, "answerId") || parseQueryParam(taskUrl, "examAnswerId"));
  const hasAnswerRecord = Boolean(answerId && answerId !== "0");
  const isExpired = Boolean(extracted.isExpired || (EXPIRED_STATUS_PATTERN.test(status) && !hasAnswerRecord));
  const isCompleted =
    extracted.forceExportable === true ||
    COMPLETED_STATUS_PATTERN.test(status) ||
    hasAnswerRecord ||
    DIRECT_VIEW_URL_PATTERN.test(taskUrl);

  return {
    id: workId,
    workId,
    answerId,
    title: title || "未命名项目",
    status,
    taskUrl,
    isExpired,
    exportable:
      extracted.forceExportable !== undefined
        ? extracted.forceExportable && !UNCOMPLETED_STATUS_PATTERN.test(status)
        : isCompleted && !UNCOMPLETED_STATUS_PATTERN.test(status)
  };
}

function extractPagination(root) {
  const pageItems = [...root.querySelectorAll("#page li, .pageDiv li")];
  let currentPage = 1;
  let totalPages = 1;

  for (const li of pageItems) {
    const num = Number.parseInt(extractVisibleText(li), 10);
    if (!Number.isFinite(num) || num <= 0) continue;
    if (num > totalPages) totalPages = num;
    if (li.classList.contains("xl-active") || li.classList.contains("active")) {
      currentPage = num;
    }
  }

  return { currentPage, totalPages };
}

function detectListKind(root, pageUrl, items) {
  if (/\/exam-ans\/|exam-list/i.test(pageUrl)) return "exam";
  const aria = root.querySelector("div.bottomList")?.getAttribute("aria-label") ?? "";
  if (aria.includes("考试")) return "exam";
  if (items.some((item) => /\/exam-ans\/|reVersionPaperMarkContentNew/i.test(item.taskUrl))) {
    return "exam";
  }
  return "work";
}

export function buildWorkListPageUrl(listUrl, pageNum) {
  try {
    const url = new URL(listUrl, DEFAULT_ORIGIN);
    if (url.pathname === "/mooc2/work/list") {
      url.pathname = "/mooc-ans/mooc2/work/list";
    }
    url.searchParams.set("pageNum", String(pageNum));
    if (/\/work\/list$/i.test(url.pathname)) {
      if (!url.searchParams.has("status")) url.searchParams.set("status", "0");
      if (!url.searchParams.has("topicId")) url.searchParams.set("topicId", "0");
    } else if (/\/exam-list$/i.test(url.pathname)) {
      if (!url.searchParams.has("status")) url.searchParams.set("status", "0");
      if (!url.searchParams.has("topicid")) url.searchParams.set("topicid", "0");
    }
    return url.href;
  } catch {
    return "";
  }
}

export function extractWorkListPage(root = document, options = {}) {
  const pageUrl = options.pageUrl || root.location?.href || root.baseURI || "";
  const pageParams = collectListPageParams(root, pageUrl);
  const rawNodes = [...root.querySelectorAll(LIST_ITEM_SELECTORS.join(","))];
  const seen = new Set();
  const items = [];

  for (const node of rawNodes) {
    const parsed = parseListItem(node, pageUrl, pageParams);
    if (!parsed || seen.has(parsed.id)) continue;
    seen.add(parsed.id);
    items.push(parsed);
  }

  if (!items.length) return null;

  const { currentPage, totalPages } = extractPagination(root);
  const progressText = extractVisibleText(root.querySelector(".work-progress-box"));
  const listKind = detectListKind(root, pageUrl, items);

  return {
    listKind,
    listUrl: pageUrl,
    currentPage,
    totalPages,
    progressText,
    items
  };
}

export function extractPageContext(root = document) {
  const pageUrl = root.location?.href || root.baseURI || "";
  const courseName = extractCourseName(root);
  const work = extractWork(root, { baseUrl: pageUrl });

  if (work.questions.length > 0) {
    return { kind: "work", pageUrl, courseName, work, workList: null };
  }

  const workList = extractWorkListPage(root, { pageUrl }) || extractChapterListPage(root, { pageUrl });
  if (workList) {
    return { kind: "work-list", pageUrl, courseName, work: null, workList };
  }

  const examOverview = extractExamOverviewPage(root, pageUrl);
  if (examOverview) {
    return { kind: "exam-overview", pageUrl, courseName, work: null, workList: null, examOverview };
  }

  return {
    kind: courseName ? "course-shell" : "none",
    pageUrl,
    courseName,
    work: null,
    workList: null
  };
}

export function mergeFrameContexts(frameEntries = []) {
  const validEntries = frameEntries.filter((entry) => entry?.result);

  const workFrames = validEntries
    .filter((entry) => entry.result.kind === "work" && entry.result.work?.questions?.length > 0)
    .sort((a, b) => b.result.work.questions.length - a.result.work.questions.length);

  if (workFrames.length > 0) {
    const work = workFrames[0].result.work;
    const shellCourseName =
      validEntries.find((entry) => entry.frameId === 0 && entry.result.courseName)?.result.courseName ||
      validEntries.find((entry) => entry.result.courseName)?.result.courseName || "";
    const enriched =
      work.isWrongBook && shellCourseName
        ? { ...work, courseName: shellCourseName, documentTitle: `${shellCourseName}-错题集` }
        : work;
    return { mode: "single", frameId: workFrames[0].frameId ?? 0, work: enriched };
  }

  const listFrames = validEntries
    .filter((entry) => entry.result.kind === "work-list" && entry.result.workList?.items?.length > 0)
    .sort((a, b) => b.result.workList.items.length - a.result.workList.items.length);

  if (listFrames.length > 0) {
    const shellCourseName =
      validEntries.find((entry) => entry.frameId === 0 && entry.result.courseName)?.result
        .courseName ||
      validEntries.find((entry) => entry.result.courseName)?.result.courseName ||
      "学习通课程";

    return {
      mode: "batch",
      frameId: listFrames[0].frameId ?? 0,
      courseName: shellCourseName,
      workList: listFrames[0].result.workList
    };
  }

  const overviewFrames = validEntries.filter(
    (entry) => entry.result.kind === "exam-overview" && entry.result.examOverview?.followupUrls?.length > 0
  );
  if (overviewFrames.length > 0) {
    return {
      mode: "exam-overview",
      frameId: overviewFrames[0].frameId ?? 0,
      courseName: overviewFrames[0].result.courseName || "学习通考试",
      examOverview: overviewFrames[0].result.examOverview
    };
  }

  return null;
}
