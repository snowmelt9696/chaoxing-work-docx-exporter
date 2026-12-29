import {
  buildChapterCardsUrl,
  buildChapterStudyAjaxUrl,
  parseChapterCardTabCount,
  parseChapterCardWorkUrls
} from "../content/chapter-extractor.js";
import { buildWorkStats, extractWork } from "../content/extractor.js";
import { isGenericWorkTitle } from "../shared/export-config.js";

function combineChapterWorks(works, fallbackTitle) {
  if (works.length === 1) {
    const single = works[0];
    if (isGenericWorkTitle(single.documentTitle)) {
      single.documentTitle = fallbackTitle;
    }
    return single;
  }
  const questions = works.flatMap((w) => w.questions).map((q, idx) => ({ ...q, number: idx + 1 }));
  return {
    documentTitle: fallbackTitle,
    courseName: works[0]?.courseName || "",
    workName: fallbackTitle,
    questions,
    stats: buildWorkStats(questions, works.some((w) => w.stats?.hasEncryptedFont))
  };
}

export async function fetchSingleChapterDetail(item, deps) {
  const { fetchRetry, detectBlocked, parseHtml, maxRetries, retryBaseMs, signal } = deps;
  const checkBlocked = (res) => (detectBlocked ? detectBlocked(res.html, res.finalUrl) : "");
  let tabIndices = [0];
  try {
    const ajaxUrl = buildChapterStudyAjaxUrl(item);
    const ajaxRes = await fetchRetry(ajaxUrl, { signal, maxRetries: 1, retryBaseMs });
    const blocked = checkBlocked(ajaxRes);
    if (blocked) return { ok: false, work: null, error: blocked };
    tabIndices = parseChapterCardTabCount(ajaxRes.html);
  } catch {
    tabIndices = [0];
  }

  const cardSettled = await Promise.allSettled(
    tabIndices.map((num) => fetchRetry(buildChapterCardsUrl({ ...item, num }), { signal, maxRetries, retryBaseMs }))
  );
  const workUrls = [];
  const seenUrls = new Set();
  let cardSuccessCount = 0;
  let lastCardError = "";
  for (const settled of cardSettled) {
    if (settled.status !== "fulfilled") {
      lastCardError = settled.reason?.message || "章节卡片拉取失败";
      continue;
    }
    cardSuccessCount += 1;
    const cardRes = settled.value;
    const blocked = checkBlocked(cardRes);
    if (blocked) return { ok: false, work: null, error: blocked };
    for (const u of parseChapterCardWorkUrls(cardRes.html, item)) {
      if (!seenUrls.has(u)) {
        seenUrls.add(u);
        workUrls.push(u);
      }
    }
  }
  if (!cardSuccessCount) return { ok: false, work: null, error: lastCardError || "章节卡片拉取失败" };
  if (!workUrls.length) return { ok: true, skipped: true, work: null, error: "无测验" };

  const workSettled = await Promise.allSettled(
    workUrls.map((workUrl) => fetchRetry(workUrl, { signal, maxRetries, retryBaseMs }))
  );
  const extracted = [];
  let workSuccessCount = 0;
  let lastWorkError = "";
  for (const settled of workSettled) {
    if (settled.status !== "fulfilled") {
      lastWorkError = settled.reason?.message || "测验页拉取失败";
      continue;
    }
    workSuccessCount += 1;
    const res = settled.value;
    const blocked = checkBlocked(res);
    if (blocked) return { ok: false, work: null, error: blocked };
    const work = extractWork(parseHtml(res.html, res.finalUrl), { baseUrl: res.finalUrl });
    if (work.questions.length) extracted.push(work);
  }
  if (!workSuccessCount) return { ok: false, work: null, error: lastWorkError || "测验页拉取失败" };
  if (!extracted.length) return { ok: true, skipped: true, work: null, error: "无已答测验" };
  return { ok: true, work: combineChapterWorks(extracted, item.title), error: "" };
}
