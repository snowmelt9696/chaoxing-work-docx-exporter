import { buildFilenameTags } from "../shared/export-config.js";
import { escapeHtml as esc, renderRunsToHtml } from "../shared/html-utils.js";
import { resolveQuestionAnswer } from "./docx-answers.js";
import { highlightQuestionRuns } from "./highlight-utils.js";
import { resolveImageSrc } from "./image-loader.js";
import { renderTablesToHtml } from "./media-table-utils.js";
import { filterAndOrderQuestions } from "./question-filter.js";
import { QUIZ_HTML_RUNTIME } from "./quiz-html-runtime.js";
import { QUIZ_HTML_STATE } from "./quiz-html-state.js";
import { QUIZ_HTML_STYLES } from "./quiz-html-styles.js";
import { sanitizeFilename } from "./text-utils.js";

const CHOICE_LETTERS_PATTERN = /^[A-J]+$/i;

function hashDeckKey(title, count) {
  const str = `${title}|${count}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `cx_quiz_v1_${h.toString(36)}_${count}`;
}

function renderImagesHtml(images, imageMap) {
  return (images ?? [])
    .map((img) => {
      const src = resolveImageSrc(img.src, imageMap);
      return src ? `<img class="q-img" src="${esc(src)}" alt="${esc(img.alt || "题目图片")}">` : "";
    })
    .join("");
}

function classifyQuestionKind(q, answerCompact, options) {
  if (q.type === "判断题" || ((answerCompact === "对" || answerCompact === "错") && options.length <= 2)) {
    return "judge";
  }
  if (options.length >= 2 && CHOICE_LETTERS_PATTERN.test(answerCompact)) {
    return answerCompact.length > 1 || q.type === "多选题" || q.type === "X型题" ? "multi" : "single";
  }
  if (options.length >= 2 && (q.type === "单选题" || q.type === "B1型题" || q.type === "A1型题" || q.type === "A2型题")) {
    return "single";
  }
  if (options.length >= 2 && q.type === "多选题") return "multi";
  return "text";
}

function serializeQuestion(q, idx, chapter, options) {
  const { useCorrectMyAnswerFallback = false, answerLettersOnly = false, highlightKeywords = false, imageMap = null } = options;
  const hasTables = Boolean(q.titleTables?.length);
  const displayTitle = hasTables ? (q.titleNoTables ?? "") : q.title;
  const baseRuns = hasTables ? (q.titleNoTablesRuns ?? null) : (q.titleRuns ?? null);
  const titleRuns = highlightKeywords ? highlightQuestionRuns(displayTitle, baseRuns) : baseRuns;
  const stemHtml = `${renderRunsToHtml(displayTitle, titleRuns)}${renderTablesToHtml(q.titleTables)}${renderImagesHtml(q.titleImages, imageMap)}`;

  let sharedHtml = "";
  if (q.sharedContext) {
    const label = q.sharedContext.label || "【共用材料】";
    const sep = q.sharedContext.label ? "<br>" : "";
    const scText = q.sharedContext.tables?.length ? (q.sharedContext.textNoTables ?? "") : q.sharedContext.text;
    sharedHtml = `<b>${esc(label)}</b>${sep}${renderRunsToHtml(scText, q.sharedContext.runs)}${renderTablesToHtml(q.sharedContext.tables)}${renderImagesHtml(q.sharedContext.images, imageMap)}`;
  }

  let opts = (q.optionItems ?? []).map((opt) => ({
    key: String(opt.label ?? "").toUpperCase(),
    html: `${renderRunsToHtml(opt.text, opt.textRuns)}${renderImagesHtml(opt.images, imageMap)}`
  }));

  const resolved = resolveQuestionAnswer(q, useCorrectMyAnswerFallback, answerLettersOnly);
  const compact = String(resolved?.compact ?? "").trim();
  const kind = classifyQuestionKind(q, compact, opts);
  let answerLetters = "";
  if (kind === "single" || kind === "multi") {
    answerLetters = CHOICE_LETTERS_PATTERN.test(compact) ? compact.toUpperCase() : "";
  } else if (kind === "judge") {
    answerLetters = compact === "对" || compact === "错" ? compact : "";
    if (answerLetters) {
      opts = [];
    } else if (opts.length === 2 && CHOICE_LETTERS_PATTERN.test(compact)) {
      answerLetters = compact.toUpperCase();
    }
  }
  const answerHtml = resolved ? renderRunsToHtml(resolved.inline, resolved.inlineRuns) : "";
  const plain = `${q.title ?? ""} ${q.sharedContext?.text ?? ""} ${(q.options ?? []).join(" ")}`.toLowerCase();

  return {
    id: `q${idx + 1}`,
    type: q.type || "题目",
    chapter,
    kind,
    stemHtml,
    sharedHtml,
    options: opts,
    answerLetters,
    answerHtml,
    wasWrong: Boolean(q.isMyAnswerWrong),
    plain
  };
}

function safeInlineJson(data) {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function buildQuizHtmlFilename(baseTitle, { wrongOnly = false, shuffle = false, workCount = 0 } = {}) {
  const base = sanitizeFilename(baseTitle || "学习通题库");
  const tags = buildFilenameTags({ wrongOnly, shuffle });
  const countTag = workCount > 0 ? `(${workCount}份)` : "";
  return `${base}${tags}${countTag}-离线刷题.html`;
}

export function buildOfflineQuizHtml(worksOrWork, options = {}) {
  const isBatch = Array.isArray(worksOrWork);
  const works = isBatch ? worksOrWork : [worksOrWork];
  const deckTitle = options.docTitle || (isBatch ? "学习通题库合集" : works[0]?.documentTitle || "学习通刷题本");
  const serialized = [];
  const chapters = [];
  const chapterSet = new Set();
  const types = [];
  const typeSet = new Set();

  for (const work of works) {
    const chapter = isBatch ? (work?.documentTitle || "") : "";
    const filtered = isBatch ? (work?.questions ?? []) : filterAndOrderQuestions(work?.questions ?? [], options);
    for (const q of filtered) {
      const item = serializeQuestion(q, serialized.length, chapter, options);
      serialized.push(item);
      if (chapter && !chapterSet.has(chapter)) { chapterSet.add(chapter); chapters.push(chapter); }
      if (item.type && !typeSet.has(item.type)) { typeSet.add(item.type); types.push(item.type); }
    }
  }

  const chapterSelect = chapters.length > 1
    ? `<select id="sel-chapter" class="sel"><option value="">全部章节(${chapters.length})</option>${chapters.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}</select>`
    : "";
  const typeSelect = types.length > 1
    ? `<select id="sel-type" class="sel"><option value="">全部题型</option>${types.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join("")}</select>`
    : "";

  const payload = {
    title: deckTitle,
    storageKey: hashDeckKey(deckTitle, serialized.length),
    questions: serialized
  };

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title>${esc(deckTitle)} · 离线刷题</title>
<style>${QUIZ_HTML_STYLES}</style>
</head>
<body>
<header class="topbar"><div class="topbar-inner">
  <div class="head-row">
    <div style="min-width:0"><h1 class="deck-title">${esc(deckTitle)}</h1><div id="stat-line" class="stat-line"></div></div>
    <button type="button" id="btn-theme" class="pill-btn" title="切换深浅色">🌓</button>
  </div>
  <div class="tools">
    <button type="button" id="btn-mode" class="pill-btn">✏️ 刷题中</button>
    <button type="button" id="btn-wrong" class="pill-btn">错题(0)</button>
    <button type="button" id="btn-star-filter" class="pill-btn">⭐ 收藏(0)</button>
    <button type="button" id="btn-sheet" class="pill-btn">📋 答题卡</button>
    ${chapterSelect}${typeSelect}
    <input type="search" id="search-box" class="search-box" placeholder="搜索题目关键词…">
  </div>
</div><div class="top-prog"><div id="top-prog-fill" class="top-prog-fill"></div></div></header>
<main class="wrap"><div id="card-host"></div><div class="credit">离线刷题本 · by snowmelt（快捷键：1-6/A-F 选题，←/→ 或左右滑切题，Enter 确认）</div></main>
<footer class="footbar"><div class="footbar-inner">
  <button type="button" id="btn-prev" class="nav-btn">← 上一题</button>
  <span id="pos-info" class="stat-line">0 / 0</span>
  <button type="button" id="btn-next" class="nav-btn primary">下一题 →</button>
</div></footer>
<div id="sheet-host"></div>
<script>window.__CX_QUIZ_DATA__ = ${safeInlineJson(payload)};</script>
<script>${QUIZ_HTML_STATE}\n${QUIZ_HTML_RUNTIME}</script>
</body>
</html>`;
}
