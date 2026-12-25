import {
  buildChapterCardsUrl,
  buildChapterStudyAjaxUrl,
  parseChapterCardTabCount,
  parseChapterCardWorkUrls
} from "../content/chapter-extractor.js";
import { extractWork } from "../content/extractor.js";

const LOGIN_REDIRECT_PATTERN = /passport2\.chaoxing\.com|\/login\b|\/v8\/login/i;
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
  const typeCounts = {};
  const distinctTypes = [];
  let withStandardAnswer = 0;
  let withCorrectMyAnswerFallback = 0;
  let wrongCount = 0;
  let imageCount = 0;

  for (const q of questions) {
    if (!typeCounts[q.type]) distinctTypes.push(q.type);
    typeCounts[q.type] = (typeCounts[q.type] ?? 0) + 1;
    if (q.answer) withStandardAnswer += 1;
    else if (q.isMyAnswerCorrect && q.myAnswer) withCorrectMyAnswerFallback += 1;
    if (q.isMyAnswerWrong) wrongCount += 1;
    imageCount +=
      (q.titleImages?.length ?? 0) +
      (q.optionItems ?? []).reduce((sum, opt) => sum + (opt.images?.length ?? 0), 0);
  }

  return {
    documentTitle: fallbackTitle,
    courseName: works[0]?.courseName || "",
    workName: fallbackTitle,
    questions,
    stats: {
      total: questions.length,
      typeCounts,
      distinctTypes,
      withStandardAnswer,
      withCorrectMyAnswerFallback,
      wrongCount,
      imageCount,
      hasEncryptedFont: works.some((w) => w.stats?.hasEncryptedFont)
    }
  };
}

export async function fetchSingleChapterDetail(item, deps) {
  const { fetchRetry, parseHtml, maxRetries, retryBaseMs, signal } = deps;
  let tabIndices = [0];
  try {
    const ajaxUrl = buildChapterStudyAjaxUrl(item);
    const ajaxRes = await fetchRetry(ajaxUrl, { signal, maxRetries: 1, retryBaseMs });
    if (LOGIN_REDIRECT_PATTERN.test(ajaxRes.finalUrl)) {
      return { ok: false, work: null, error: "登录已过期，请刷新学习通页面后重试" };
    }
    tabIndices = parseChapterCardTabCount(ajaxRes.html);
  } catch {
    tabIndices = [0];
  }

  const workUrls = [];
  const seenUrls = new Set();
  for (const num of tabIndices) {
    const cardUrl = buildChapterCardsUrl({ ...item, num });
    const cardRes = await fetchRetry(cardUrl, { signal, maxRetries, retryBaseMs });
    if (LOGIN_REDIRECT_PATTERN.test(cardRes.finalUrl)) {
      return { ok: false, work: null, error: "登录已过期，请刷新学习通页面后重试" };
    }
    for (const u of parseChapterCardWorkUrls(cardRes.html, item)) {
      if (!seenUrls.has(u)) {
        seenUrls.add(u);
        workUrls.push(u);
      }
    }
  }

  if (!workUrls.length) return { ok: true, skipped: true, work: null, error: "无测验" };

  const extracted = [];
  for (const workUrl of workUrls) {
    const res = await fetchRetry(workUrl, { signal, maxRetries, retryBaseMs });
    if (LOGIN_REDIRECT_PATTERN.test(res.finalUrl)) {
      return { ok: false, work: null, error: "登录已过期，请刷新学习通页面后重试" };
    }
    const work = extractWork(parseHtml(res.html, res.finalUrl), { baseUrl: res.finalUrl });
    if (work.questions.length) extracted.push(work);
  }
  if (!extracted.length) return { ok: true, skipped: true, work: null, error: "无已答测验" };
  return { ok: true, work: combineChapterWorks(extracted, item.title), error: "" };
}
