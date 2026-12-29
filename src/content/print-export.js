import { escapeHtml as esc, renderRunsToHtml as renderRunsHtml } from "../shared/html-utils.js";
import { computeBlankUnderscores, convertQuestionToCloze } from "./cloze-transform.js";
import { resolveQuestionAnswer } from "./docx-answers.js";
import { CHINESE_NUMERALS } from "./docx-theme.js";
import { computeOptionColumns, highlightQuestionRuns } from "./highlight-utils.js";
import { resolveImageSrc } from "./image-loader.js";
import { renderTablesToHtml } from "./media-table-utils.js";
import { PRINT_STYLES } from "./print-styles.js";
import { filterAndOrderQuestions, groupQuestionsByType } from "./question-filter.js";

function renderImagesHtml(images, imageMap) {
  return (images ?? [])
    .map((img) => {
      const src = resolveImageSrc(img.src, imageMap);
      return src ? `<img class="q-img" src="${esc(src)}" alt="${esc(img.alt || "题目图片")}">` : "";
    })
    .join("");
}

function renderEndAnswerBlocks(entries) {
  const chunks = [];
  let shortBuf = [];
  const flush = () => {
    if (!shortBuf.length) return;
    const rows = [];
    for (let i = 0; i < shortBuf.length; i += 5) {
      const cells = Array.from({ length: 5 }, (_, idx) => {
        const item = shortBuf[i + idx];
        return item
          ? `<td><span class="k">${item.number}. </span><span class="v">${esc(item.resolved.compact)}</span></td>`
          : "<td></td>";
      }).join("");
      rows.push(`<tr>${cells}</tr>`);
    }
    chunks.push(`<table class="ans-grid">${rows.join("")}</table>`);
    shortBuf = [];
  };

  for (const entry of entries) {
    if (entry.resolved.compact.length <= 6) shortBuf.push(entry);
    else {
      flush();
      chunks.push(
        `<p class="q-title"><span class="q-num">${entry.number}. </span>${renderRunsHtml(entry.resolved.compact, entry.resolved.inlineRuns)}</p>`
      );
    }
  }
  flush();
  return chunks.join("");
}

function renderClozeBlockHtml(q, options, endEntries) {
  const { answerMode = "inline", useCorrectMyAnswerFallback = false, imageMap = null, highlightKeywords = false } = options;
  const clz = convertQuestionToCloze(q, { useCorrectMyAnswerFallback, highlightKeywords });
  const negTag = clz.isNegative ? '<span class="clz-neg">排除</span>' : "";
  const body = clz.segments.map((seg) => {
    if (seg.kind === "text") return renderRunsHtml(seg.text, seg.runs);
    if (seg.block) {
      return answerMode === "inline"
        ? `<div class="ans"><span class="ans-tag">要点：</span>${renderRunsHtml(seg.text, seg.runs)}</div>`
        : '<div class="ans">作答要点：________________________________</div>';
    }
    return answerMode === "inline"
      ? `<span class="clz-in">${renderRunsHtml(seg.text, seg.runs)}</span>`
      : `<span class="clz-blank">${computeBlankUnderscores(seg.text)}</span>`;
  }).join("");
  if (answerMode === "end" && clz.hasAnswer) {
    endEntries.push({ number: q.number, resolved: { compact: clz.answerCompact, inlineRuns: null } });
  }
  const optsHtml = clz.keepOptions
    ? clz.optionItems
        .map(
          (o) =>
            `<div class="opt"><span class="opt-label">${esc(o.label)}. </span>${renderRunsHtml(o.text, o.textRuns)}${renderImagesHtml(o.images, imageMap)}</div>`
        )
        .join("")
    : "";
  const noteHtml = clz.note ? `<div class="clz-note">注：${esc(clz.note)}</div>` : "";
  return `<div class="q-block"><p class="q-title"><span class="q-num">${q.number}. </span>${negTag}${body}</p>${renderTablesToHtml(clz.titleTables)}${renderImagesHtml(q.titleImages, imageMap)}${optsHtml}${noteHtml}</div>`;
}

function renderWorkHtml(work, options, includeChapterHeading) {
  const {
    answerMode = "inline",
    useCorrectMyAnswerFallback = false,
    answerLettersOnly = false,
    imageMap = null,
    highlightKeywords = false,
    compactLayout = false,
    clozeMode = false,
    shuffle = false
  } = options;
  const questions = filterAndOrderQuestions(work.questions, options);
  const groups = shuffle ? [{ type: "模拟测验", items: questions }] : groupQuestionsByType(questions);
  const showSectionHeaders = !shuffle && groups.length > 1;
  const parts = [];
  if (includeChapterHeading && work.documentTitle) {
    parts.push(`<h1 class="chapter">${esc(work.documentTitle)}</h1>`);
  }

  let renderedNum = 0;
  let lastSharedId = "";
  const endEntries = [];
  groups.forEach((group, groupIdx) => {
    if (showSectionHeaders) {
      const idxText = CHINESE_NUMERALS[groupIdx] ?? String(groupIdx + 1);
      parts.push(`<h2 class="section">${idxText}、${esc(group.type)}</h2>`);
    }
    for (const rawQ of group.items) {
      renderedNum += 1;
      const q = { ...rawQ, number: renderedNum };
      if (q.sharedContext && q.sharedContext.id !== lastSharedId) {
        lastSharedId = q.sharedContext.id;
        const label = q.sharedContext.label || "【共用材料】";
        const sep = q.sharedContext.label ? "<br>" : "";
        const scText = q.sharedContext.tables?.length ? (q.sharedContext.textNoTables ?? "") : q.sharedContext.text;
        parts.push(
          `<div class="shared"><b>${esc(label)}</b>${sep}${renderRunsHtml(scText, q.sharedContext.runs)}${renderTablesToHtml(q.sharedContext.tables)}${renderImagesHtml(q.sharedContext.images, imageMap)}</div>`
        );
      }
      if (clozeMode) {
        parts.push(renderClozeBlockHtml(q, options, endEntries));
        continue;
      }
      const cols = computeOptionColumns(q.optionItems, { compactLayout });
      const optsInner = (q.optionItems ?? [])
        .map(
          (opt) =>
            `<div class="opt"><span class="opt-label">${esc(opt.label)}. </span>${renderRunsHtml(opt.text, opt.textRuns)}${renderImagesHtml(opt.images, imageMap)}</div>`
        )
        .join("");
      const optsHtml = cols > 1 ? `<div class="opts-grid-2">${optsInner}</div>` : optsInner;
      const hasTables = Boolean(q.titleTables?.length);
      const displayTitle = hasTables ? (q.titleNoTables ?? "") : q.title;
      const baseRuns = hasTables ? (q.titleNoTablesRuns ?? null) : q.titleRuns;
      const titleRuns = highlightKeywords ? highlightQuestionRuns(displayTitle, baseRuns) : baseRuns;
      const resolved =
        answerMode === "none"
          ? null
          : resolveQuestionAnswer(q, useCorrectMyAnswerFallback, answerLettersOnly);
      let ansHtml = "";
      if (answerMode === "inline" && resolved) {
        const tag = resolved.isFallback ? "参考答案：" : "正确答案：";
        ansHtml = `<div class="ans${resolved.isFallback ? " fb" : ""}"><span class="ans-tag">${tag}</span>${renderRunsHtml(resolved.inline, resolved.inlineRuns)}</div>`;
      } else if (answerMode === "end" && resolved) {
        endEntries.push({ number: q.number, resolved });
      }
      parts.push(
        `<div class="q-block"><p class="q-title"><span class="q-num">${q.number}. </span>${renderRunsHtml(displayTitle, titleRuns)}</p>${renderTablesToHtml(q.titleTables)}${renderImagesHtml(q.titleImages, imageMap)}${optsHtml}${ansHtml}</div>`
      );
    }
  });
  return { bodyHtml: parts.join("\n"), endEntries };
}

export function buildExamPrintHtml(worksOrWork, options = {}) {
  const isBatch = Array.isArray(worksOrWork);
  const works = isBatch ? worksOrWork : [worksOrWork];
  const docTitle = options.docTitle || (isBatch ? "学习通题库合集" : works[0]?.documentTitle || "学习通题库");
  const bodyChunks = [];
  const endGroups = [];

  for (const work of works) {
    const { bodyHtml, endEntries } = renderWorkHtml(work, options, isBatch);
    if (bodyHtml) bodyChunks.push(bodyHtml);
    if (endEntries.length) endGroups.push({ title: work.documentTitle, entries: endEntries });
  }

  let endHtml = "";
  if (options.answerMode === "end" && endGroups.length) {
    const inner = endGroups
      .map((g) => `${isBatch && g.title ? `<h2 class="section">${esc(g.title)}</h2>` : ""}${renderEndAnswerBlocks(g.entries)}`)
      .join("\n");
    endHtml = `<section class="end-section"><h1 class="chapter">参考答案</h1>${inner}</section>`;
  }

  const compactPageRule = options.compactLayout ? "@page { size: A4; margin: 11mm 10mm 13mm; }" : "";
  const bodyClass = options.compactLayout ? ' class="compact"' : "";
  return `<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><title>${esc(docTitle)}</title><style>${PRINT_STYLES}${compactPageRule}</style></head><body${bodyClass}><div class="exam-body">${bodyChunks.join("\n")}</div>${endHtml}</body></html>`;
}

let activePrintFrame = null;

export function openPrintExamView(html) {
  if (activePrintFrame) {
    activePrintFrame.remove();
    activePrintFrame = null;
  }
  const iframe = document.createElement("iframe");
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;";
  document.body.append(iframe);
  activePrintFrame = iframe;
  const win = iframe.contentWindow;
  const doc = iframe.contentDocument;
  if (!win || !doc) {
    iframe.remove();
    activePrintFrame = null;
    throw new Error("当前浏览器禁止创建打印视图");
  }
  doc.open();
  doc.write(html);
  doc.close();

  const cleanup = () => {
    if (activePrintFrame === iframe) activePrintFrame = null;
    iframe.remove();
  };

  const imgs = [...doc.querySelectorAll("img")];
  const waitImages = Promise.all(
    imgs.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise((resolve) => {
            img.addEventListener("load", resolve, { once: true });
            img.addEventListener("error", resolve, { once: true });
          })
    )
  );
  const timeout = new Promise((resolve) => setTimeout(resolve, 2500));
  return Promise.race([waitImages, timeout]).then(() => {
    const fallbackTimer = setTimeout(cleanup, 300_000);
    win.addEventListener(
      "afterprint",
      () => {
        clearTimeout(fallbackTimer);
        cleanup();
      },
      { once: true }
    );
    win.focus();
    win.print();
  });
}
