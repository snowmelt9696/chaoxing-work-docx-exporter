import { buildWorkStats } from "../content/extractor.js";
import { extractWrongBookQuestions } from "../content/wrong-book-extractor.js";

const MAX_WRONG_BOOK_PAGES = 30;
const PAGE_DELAY_MS = 120;

function sleep(ms) {
  return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
}

function defaultParseHtml(html) {
  if (typeof DOMParser !== "function") {
    throw new Error("当前环境缺少 DOMParser，无法解析错题集分页。");
  }
  return new DOMParser().parseFromString(html, "text/html");
}

function buildQuestionDedupKey(question) {
  if (question.sourceRecordId) return `rec:${question.sourceRecordId}`;
  return `txt:${question.type}|${question.title}|${question.answerCompact}`;
}

export async function hydrateWrongBookWork(work, fetcher, options = {}) {
  const meta = work?.wrongBookMeta;
  if (!meta?.hasMore || typeof fetcher !== "function") return work;

  const parseHtml = options.parseHtml ?? defaultParseHtml;
  const delayMs = options.delayMs ?? PAGE_DELAY_MS;
  const onProgress = options.onProgress;
  const maxPage = Math.min(meta.totalPage || 1, MAX_WRONG_BOOK_PAGES);

  const merged = [...(work.questions ?? [])];
  const seenKeys = new Set(merged.map(buildQuestionDedupKey));
  let cardOffset = Number(meta.loadedCards || merged.length || 0);

  for (let page = Math.max(2, meta.nextPage || 2); page <= maxPage; page += 1) {
    onProgress?.({ page, totalPage: maxPage, loaded: merged.length });
    const form = new URLSearchParams({
      clazzid: meta.params?.clazzid ?? "",
      courseid: meta.params?.courseid ?? "",
      cpi: meta.params?.cpi ?? "",
      type: meta.params?.type ?? "",
      pageNum: String(page),
      keyWord: meta.params?.keyWord ?? "",
      topicArr: meta.params?.topicArr ?? "",
      index: String(cardOffset),
      stuId: meta.params?.stuId ?? ""
    });

    const response = await fetcher(meta.postUrl, {
      method: "POST",
      body: form.toString(),
      headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" }
    });
    const html = typeof response === "string" ? response : (response?.html ?? "");
    if (!html.trim()) break;

    const doc = parseHtml(html);
    const { questions, cardCount } = extractWrongBookQuestions(doc, meta.postUrl, new Map());
    if (!cardCount && !questions.length) break;

    cardOffset += cardCount;
    for (const q of questions) {
      const key = buildQuestionDedupKey(q);
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      merged.push(q);
    }

    if (page < maxPage && delayMs > 0) await sleep(delayMs);
  }

  const numbered = merged.map((question, idx) => ({ ...question, number: idx + 1 }));
  return {
    ...work,
    questions: numbered,
    stats: buildWorkStats(numbered, Boolean(work.stats?.hasEncryptedFont)),
    wrongBookMeta: { ...meta, hasMore: false, loadedCards: cardOffset }
  };
}
