import {
  buildChapterCardsUrl,
  buildChapterStudyAjaxUrl,
  parseChapterCardTabCount,
  parseChapterCardWorkUrls
} from "../content/chapter-extractor.js";
import { buildWorkStats, extractWork } from "../content/extractor.js";

const GENERIC_TITLES = new Set(["学习通作业", "作业详情", "查看详情", "当前作业"]);

function combineChapterWorks(works, fallbackTitle) {
  if (works.length === 1) {
    const single = works[0];
    if (!single.documentTitle || GENERIC_TITLES.has(single.documentTitle)) {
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

  const cardResults = await Promise.all(
    tabIndices.map((num) => fetchRetry(buildChapterCardsUrl({ ...item, num }), { signal, maxRetries, retryBaseMs }))
  );
  const workUrls = [];
  const seenUrls = new Set();
  for (const cardRes of cardResults) {
    const blocked = checkBlocked(cardRes);
    if (blocked) return { ok: false, work: null, error: blocked };
    for (const u of parseChapterCardWorkUrls(cardRes.html, item)) {
      if (!seenUrls.has(u)) {
        seenUrls.add(u);
        workUrls.push(u);
      }
    }
  }

  if (!workUrls.length) return { ok: true, skipped: true, work: null, error: "无测验" };

  const workResults = await Promise.all(
    workUrls.map((workUrl) => fetchRetry(workUrl, { signal, maxRetries, retryBaseMs }))
  );
  const extracted = [];
  for (const res of workResults) {
    const blocked = checkBlocked(res);
    if (blocked) return { ok: false, work: null, error: blocked };
    const work = extractWork(parseHtml(res.html, res.finalUrl), { baseUrl: res.finalUrl });
    if (work.questions.length) extracted.push(work);
  }
  if (!extracted.length) return { ok: true, skipped: true, work: null, error: "无已答测验" };
  return { ok: true, work: combineChapterWorks(extracted, item.title), error: "" };
}
