const DEFAULT_ORIGIN = "https://mooc1.chaoxing.com/";
const VIEW_EXAM_PATTERN = /viewExamAnswer\s*\(\s*['"]?(\d+)['"]?\s*,\s*['"]?(\d+)['"]?\s*\)/i;
const LOOK_PAPER_PATTERN =
  /lookUpPaper\s*\(\s*['"]?(\d+)['"]?\s*,\s*['"]?(\d+)['"]?\s*,\s*['"]?(\d+)['"]?\s*,\s*['"]?(\d+)['"]?\s*,\s*['"]([^'"]*)['"]\s*\)/i;
const GO_TEST_PATTERN = /goTest\s*\(\s*['"]?(\d+)['"]?\s*,\s*['"]?(\d+)['"]?/i;

export function collectListPageParams(root, pageUrl) {
  let urlObj = null;
  try { urlObj = pageUrl ? new URL(pageUrl) : null; } catch {}
  const pick = (names) => {
    for (const name of names) {
      const el = root.querySelector?.(`input[id="${name}"], input[name="${name}"]`);
      const v = (el?.getAttribute?.("value") || el?.value || "").trim();
      if (v) return v;
    }
    for (const name of names) {
      const v = urlObj?.searchParams?.get(name)?.trim();
      if (v) return v;
    }
    return "";
  };
  return {
    courseId: pick(["courseId", "courseid"]),
    classId: pick(["classId", "clazzid", "clazzId"]),
    cpi: pick(["cpi"]),
    openc: pick(["openc"])
  };
}

export function buildExamOnclickTask(onclick, baseUrl, pageParams) {
  let origin = DEFAULT_ORIGIN;
  try { origin = new URL(baseUrl || DEFAULT_ORIGIN).origin; } catch {}

  const viewMatch = onclick.match(VIEW_EXAM_PATTERN);
  if (viewMatch) {
    const [, examId, answerId] = viewMatch;
    const url = new URL("/exam-ans/exam/test/look", origin);
    if (pageParams.courseId) url.searchParams.set("courseId", pageParams.courseId);
    if (pageParams.classId) url.searchParams.set("classId", pageParams.classId);
    url.searchParams.set("examId", examId);
    url.searchParams.set("examAnswerId", answerId);
    if (pageParams.cpi) url.searchParams.set("cpi", pageParams.cpi);
    if (pageParams.openc) url.searchParams.set("openc", pageParams.openc);
    return { taskUrl: url.href, id: examId, answerId, forceExportable: true };
  }

  const lookMatch = onclick.match(LOOK_PAPER_PATTERN);
  if (lookMatch) {
    const [, relId, courseId, paperId, pos, enc] = lookMatch;
    const url = new URL("/exam-ans/exam/lookPaper", origin);
    url.searchParams.set("courseId", courseId || pageParams.courseId);
    if (pageParams.classId) url.searchParams.set("classId", pageParams.classId);
    url.searchParams.set("paperId", paperId);
    url.searchParams.set("p", pos || "1");
    url.searchParams.set("ut", "s");
    if (pageParams.cpi) url.searchParams.set("cpi", pageParams.cpi);
    url.searchParams.set("examRelationId", relId);
    if (enc) url.searchParams.set("enc", enc);
    url.searchParams.set("newMooc", "true");
    if (pageParams.openc) url.searchParams.set("openc", pageParams.openc);
    return { taskUrl: url.href, id: relId, answerId: "", forceExportable: true, isExpired: true };
  }

  const goMatch = onclick.match(GO_TEST_PATTERN);
  if (goMatch) {
    return {
      taskUrl: `${origin}/exam-ans/exam/test/pending?examId=${goMatch[2]}`,
      id: `pending-${goMatch[2]}`,
      answerId: "",
      forceExportable: false
    };
  }
  return null;
}

export function findExamFollowupUrls(doc, baseUrl) {
  const link = doc.querySelector(
    'a[href*="reVersionPaperMarkContentNew"], a[href*="/mycourse/transfer"], a.btnBlue[href*="/exam-ans/"]'
  );
  const rawHref = link?.getAttribute("href")?.trim();
  if (!rawHref || /^(?:javascript|vbscript|data):/i.test(rawHref)) return [];
  const urls = [];
  try {
    const primary = new URL(rawHref, baseUrl);
    urls.push(primary.href);
    const refer = primary.searchParams.get("refer");
    if (refer && /reVersionPaperMarkContentNew/i.test(refer)) {
      const direct = new URL(refer, primary.origin);
      const base = new URL(baseUrl);
      for (const k of ["cpi", "openc"]) {
        if (!direct.searchParams.has(k) && base.searchParams.get(k)) {
          direct.searchParams.set(k, base.searchParams.get(k));
        }
      }
      if (direct.href !== primary.href) urls.push(direct.href);
    }
  } catch {}
  return urls;
}

export function extractExamOverviewPage(root, pageUrl) {
  if (!/\/exam\/test\/look\b|\/exam-ans\//i.test(String(pageUrl || ""))) return null;
  const followupUrls = findExamFollowupUrls(root, pageUrl);
  if (!followupUrls.length) return null;
  const titleEl = root.querySelector?.("h2.mark_title, .mark_title, .examTitle, .paperTitle, .title, h2, h3");
  const rawTitle = (titleEl?.textContent ?? "").replace(/\s+/g, " ").trim();
  const pageTitle = (root.title ?? "").replace(/\s*[-_|].*$/, "").trim();
  return {
    title: rawTitle || pageTitle || "考试试卷",
    followupUrls
  };
}
