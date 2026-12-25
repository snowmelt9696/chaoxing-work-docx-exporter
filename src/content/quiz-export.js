import { resolveQuestionAnswer } from "./docx-answers.js";
import { highlightQuestionRuns } from "./highlight-utils.js";
import { resolveImageSrc } from "./image-loader.js";
import { filterAndOrderQuestions } from "./question-filter.js";
import { QUIZ_CLIENT_SCRIPT, QUIZ_STYLES } from "./quiz-template.js";

const TRUE_ANSWER_PATTERN = /^(对|正确|是|√|true|yes)$/i;
const FALSE_ANSWER_PATTERN = /^(错|错误|否|×|false|no)$/i;
const TRUE_OPTION_PATTERN = /^(对|正确|是|√|true)/i;
const FALSE_OPTION_PATTERN = /^(错|错误|否|×|false)/i;

function esc(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderRunsHtml(text, runs) {
  if (!runs?.length) return esc(text).replace(/\n/g, "<br>");
  return runs
    .map((seg) => {
      let chunk = esc(seg.text).replace(/\n/g, "<br>");
      if (seg.superScript) chunk = `<sup>${chunk}</sup>`;
      if (seg.subScript) chunk = `<sub>${chunk}</sub>`;
      if (seg.italics) chunk = `<i>${chunk}</i>`;
      if (seg.underline) chunk = `<u>${chunk}</u>`;
      if (seg.highlight) chunk = `<mark class="hl">${chunk}</mark>`;
      return chunk;
    })
    .join("");
}

function renderImagesHtml(images, imageMap) {
  return (images ?? [])
    .map((img) => {
      const src = resolveImageSrc(img.src, imageMap);
      return `<img class="q-img" src="${esc(src)}" alt="${esc(img.alt || "题目图片")}">`;
    })
    .join("");
}

export function parseObjectiveAnswerLetters(compact, optionItems = []) {
  const clean = String(compact ?? "").trim();
  if (!clean || !optionItems.length) return [];

  const validLabels = new Set(optionItems.map((o) => String(o.label ?? "").toUpperCase()).filter(Boolean));
  if (/^[A-J](?:[\s,，、;；]*[A-J])*$/i.test(clean)) {
    const letters = [...new Set(clean.toUpperCase().match(/[A-J]/g) ?? [])];
    return letters.filter((l) => validLabels.has(l));
  }

  if (TRUE_ANSWER_PATTERN.test(clean)) {
    const matched = optionItems.find((o) => TRUE_OPTION_PATTERN.test(String(o.text ?? "").trim()));
    return matched?.label ? [matched.label.toUpperCase()] : [];
  }
  if (FALSE_ANSWER_PATTERN.test(clean)) {
    const matched = optionItems.find((o) => FALSE_OPTION_PATTERN.test(String(o.text ?? "").trim()));
    return matched?.label ? [matched.label.toUpperCase()] : [];
  }

  const exactOption = optionItems.find(
    (o) => String(o.text ?? "").trim().toLowerCase() === clean.toLowerCase()
  );
  return exactOption?.label ? [exactOption.label.toUpperCase()] : [];
}

function hashKey(text) {
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) {
    hash = ((hash << 5) + hash + text.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36);
}

function serializeQuizQuestion(question, meta) {
  const { id, chapter, useFallback, imageMap, highlightKeywords } = meta;
  const resolved = resolveQuestionAnswer(question, useFallback);
  const options = (question.optionItems ?? []).map((opt) => ({
    label: String(opt.label ?? "").toUpperCase(),
    html: `${renderRunsHtml(opt.text, opt.textRuns)}${renderImagesHtml(opt.images, imageMap)}`
  }));
  const correctLabels = resolved ? parseObjectiveAnswerLetters(resolved.compact, question.optionItems) : [];
  const isMulti =
    correctLabels.length > 1 ||
    /多选|不定项/.test(String(question.type ?? ""));
  const titleRuns = highlightKeywords
    ? highlightQuestionRuns(question.title, question.titleRuns)
    : question.titleRuns;

  return {
    id,
    chapter,
    type: question.type || "题目",
    sharedId: question.sharedContext?.id ? `${chapter}::${question.sharedContext.id}` : "",
    sharedHtml: question.sharedContext
      ? `${renderRunsHtml(question.sharedContext.text, question.sharedContext.runs)}${renderImagesHtml(question.sharedContext.images, imageMap)}`
      : "",
    titleHtml: `${renderRunsHtml(question.title, titleRuns)}${renderImagesHtml(question.titleImages, imageMap)}`,
    options,
    correctLabels,
    isMulti,
    answerHtml: resolved ? renderRunsHtml(resolved.inline, resolved.inlineRuns) : "",
    isFallback: Boolean(resolved?.isFallback),
    wasWrong: Boolean(question.isMyAnswerWrong)
  };
}

function safeInlineJson(value) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function buildOfflineQuizHtml(worksOrWork, options = {}) {
  const isBatch = Array.isArray(worksOrWork);
  const works = isBatch ? worksOrWork : [worksOrWork];
  const docTitle = options.docTitle || (isBatch ? "学习通离线刷题卷" : works[0]?.documentTitle || "学习通离线刷题");
  const useFallback = Boolean(options.useCorrectMyAnswerFallback);
  const highlightKeywords = Boolean(options.highlightKeywords);
  const imageMap = options.imageMap ?? null;

  const questions = [];
  const chapters = [];
  const seenChapters = new Set();
  let seq = 1;

  for (const work of works) {
    const chapter = work?.documentTitle || "";
    const list = filterAndOrderQuestions(work?.questions ?? [], options);
    if (!list.length) continue;
    if (chapter && !seenChapters.has(chapter)) {
      seenChapters.add(chapter);
      chapters.push(chapter);
    }
    for (const q of list) {
      questions.push(
        serializeQuizQuestion(q, {
          id: `q${seq}`,
          chapter,
          useFallback,
          imageMap,
          highlightKeywords
        })
      );
      seq += 1;
    }
  }

  const storageKey = hashKey(`${docTitle}|${questions.length}|${questions[0]?.titleHtml?.slice(0, 24) || ""}`);
  const payload = { title: docTitle, storageKey, chapters, questions };
  const chapterSelect =
    chapters.length > 1
      ? `<select id="cx-chap" aria-label="章节筛选"><option value="all">全部章节（${chapters.length}）</option>${chapters.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}</select>`
      : "";

  return `<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>${esc(docTitle)} · 离线刷题</title><style>${QUIZ_STYLES}</style></head><body><header class="topbar"><div class="topbar-in"><div class="head-row"><h1>${esc(docTitle)}</h1><div class="seg" role="group" aria-label="模式"><button type="button" data-mode="quiz" aria-pressed="true">刷题模式</button><button type="button" data-mode="study" aria-pressed="false">背题模式</button></div></div><div id="cx-stats" class="stats"></div><div class="bar"><div id="cx-bar" class="bar-fill"></div></div><div class="ctrl"><div class="seg" role="group" aria-label="筛选"><button type="button" data-filter="all" aria-pressed="true">全部</button><button type="button" data-filter="todo" aria-pressed="false">未做</button><button type="button" data-filter="wrong" aria-pressed="false">错题</button><button type="button" data-filter="fav" aria-pressed="false">收藏</button></div>${chapterSelect}<button id="cx-shuffle" class="btn" type="button">乱序重刷</button><button id="cx-reset" class="btn" type="button">重置进度</button></div></div></header><main class="wrap"><div id="cx-list"></div><footer class="credit">离线互动刷题卷 · by snowmelt</footer></main><script id="cx-quiz-data" type="application/json">${safeInlineJson(payload)}</script><script>${QUIZ_CLIENT_SCRIPT}</script></body></html>`;
}
