import { computeBlankUnderscores, convertQuestionToCloze } from "./cloze-transform.js";
import { resolveQuestionAnswer } from "./docx-answers.js";
import { computeOptionColumns, highlightQuestionRuns } from "./highlight-utils.js";
import { resolveImageSrc } from "./image-loader.js";
import { filterAndOrderQuestions } from "./question-filter.js";

const PRINT_STYLES = `
@page { size: A4; margin: 18mm 18mm 20mm; }
* { box-sizing: border-box; }
body {
  margin: 0;
  color: #1f2937;
  font-family: "Times New Roman", "SimSun", "Songti SC", serif;
  font-size: 12pt;
  line-height: 1.65;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
h1.chapter {
  margin: 18pt 0 10pt;
  padding-bottom: 4pt;
  border-bottom: 1.5pt solid #1e3a5f;
  color: #1e3a5f;
  font-family: "Calibri", "Microsoft YaHei", "PingFang SC", sans-serif;
  font-size: 15pt;
  page-break-after: avoid;
}
h1.chapter:first-child { margin-top: 0; }
h2.section {
  margin: 14pt 0 8pt;
  padding-bottom: 3pt;
  border-bottom: 0.75pt solid #cbd5e1;
  color: #1e3a5f;
  font-family: "Calibri", "Microsoft YaHei", "PingFang SC", sans-serif;
  font-size: 13pt;
  page-break-after: avoid;
}
.shared {
  margin: 8pt 0;
  padding: 6pt 10pt;
  border-left: 2.5pt solid #64748b;
  background: #f8fafc;
  font-size: 11.5pt;
}
.shared b { color: #1e3a5f; font-family: "Calibri", "Microsoft YaHei", sans-serif; }
.q-block { margin-bottom: 11pt; }
.q-title { padding-left: 22pt; text-indent: -22pt; margin: 0 0 4pt; }
.q-num, .opt-label { color: #1e3a5f; font-weight: 700; }
.opt { padding-left: 38pt; text-indent: -18pt; margin: 2pt 0; color: #27272a; font-size: 11.5pt; }
.ans {
  margin: 5pt 0 0 22pt;
  padding: 4pt 8pt;
  border-left: 2.5pt solid #1d6f42;
  background: #f4f8f6;
  font-size: 11pt;
}
.ans.fb { border-left-color: #2563eb; background: #eff6ff; }
.ans-tag { font-weight: 700; color: #166534; }
.ans.fb .ans-tag { color: #1d4ed8; }
.q-img { display: block; max-width: 90%; max-height: 220pt; margin: 5pt 0 5pt 22pt; border-radius: 3pt; }
.end-section { page-break-before: always; }
.ans-grid { width: 100%; border-collapse: collapse; margin: 6pt 0 10pt; table-layout: fixed; }
.ans-grid td { padding: 4pt 5pt; border-bottom: 0.5pt solid #e5e7eb; font-size: 11pt; }
.ans-grid .k { color: #1e3a5f; font-weight: 700; }
.ans-grid .v { color: #166534; font-weight: 700; }
.hl { color: #b91c1c; font-weight: 700; text-decoration: underline; text-underline-offset: 2pt; }
body.compact { font-size: 9.5pt; line-height: 1.42; }
body.compact .exam-body { column-count: 2; column-gap: 14pt; column-rule: 0.5pt solid #e2e8f0; }
body.compact h1.chapter { column-span: all; font-size: 13pt; margin: 10pt 0 7pt; }
body.compact .q-block { break-inside: avoid; margin-bottom: 6pt; }
body.compact .q-title { padding-left: 18pt; text-indent: -18pt; margin-bottom: 2pt; }
body.compact .opt { padding-left: 28pt; text-indent: -14pt; margin: 1pt 0; font-size: 9pt; }
body.compact .ans { margin: 3pt 0 0 18pt; padding: 2.5pt 6pt; font-size: 8.8pt; }
body.compact .q-img { max-width: 96%; max-height: 140pt; margin: 3pt 0 3pt 18pt; }
.opts-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1pt 8pt; padding-left: 18pt; }
.opts-grid-2 .opt { padding-left: 14pt; text-indent: -14pt; margin: 0; }
.clz-in { color: #b91c1c; font-weight: 700; text-decoration: underline; text-underline-offset: 2pt; padding: 0 2pt; }
.clz-blank { color: #64748b; padding: 0 2pt; }
.clz-neg { display: inline-block; margin-right: 4pt; padding: 0 4pt; border-radius: 3pt; background: #fef2f2; color: #b91c1c; font-size: 9pt; font-weight: 700; }
.clz-note { margin: 2pt 0 0 22pt; color: #64748b; font-size: 9.5pt; font-style: italic; }
`;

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
      if (seg.highlight) chunk = `<span class="hl">${chunk}</span>`;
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
    ? clz.optionItems.map((o) => `<div class="opt"><span class="opt-label">${esc(o.label)}. </span>${renderRunsHtml(o.text, o.textRuns)}</div>`).join("")
    : "";
  const noteHtml = clz.note ? `<div class="clz-note">注：${esc(clz.note)}</div>` : "";
  return `<div class="q-block"><p class="q-title"><span class="q-num">${q.number}. </span>${negTag}${body}</p>${renderImagesHtml(q.titleImages, imageMap)}${optsHtml}${noteHtml}</div>`;
}

function renderWorkHtml(work, options, includeChapterHeading) {
  const {
    answerMode = "inline",
    useCorrectMyAnswerFallback = false,
    imageMap = null,
    highlightKeywords = false,
    compactLayout = false,
    clozeMode = false
  } = options;
  const questions = filterAndOrderQuestions(work.questions, options);
  const parts = [];
  if (includeChapterHeading && work.documentTitle) {
    parts.push(`<h1 class="chapter">${esc(work.documentTitle)}</h1>`);
  }

  let lastSharedId = "";
  const endEntries = [];
  for (const q of questions) {
    if (q.sharedContext && q.sharedContext.id !== lastSharedId) {
      lastSharedId = q.sharedContext.id;
      parts.push(
        `<div class="shared"><b>【共用材料】</b>${renderRunsHtml(q.sharedContext.text, q.sharedContext.runs)}${renderImagesHtml(q.sharedContext.images, imageMap)}</div>`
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
    const titleRuns = highlightKeywords ? highlightQuestionRuns(q.title, q.titleRuns) : q.titleRuns;
    const resolved = answerMode === "none" ? null : resolveQuestionAnswer(q, useCorrectMyAnswerFallback);
    let ansHtml = "";
    if (answerMode === "inline" && resolved) {
      const tag = resolved.isFallback ? "参考答案：" : "正确答案：";
      ansHtml = `<div class="ans${resolved.isFallback ? " fb" : ""}"><span class="ans-tag">${tag}</span>${renderRunsHtml(resolved.inline, resolved.inlineRuns)}</div>`;
    } else if (answerMode === "end" && resolved) {
      endEntries.push({ number: q.number, resolved });
    }
    parts.push(
      `<div class="q-block"><p class="q-title"><span class="q-num">${q.number}. </span>${renderRunsHtml(q.title, titleRuns)}</p>${renderImagesHtml(q.titleImages, imageMap)}${optsHtml}${ansHtml}</div>`
    );
  }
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

export function openPrintExamView(html) {
  const iframe = document.createElement("iframe");
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;";
  document.body.append(iframe);
  const win = iframe.contentWindow;
  const doc = iframe.contentDocument;
  if (!win || !doc) {
    iframe.remove();
    throw new Error("当前浏览器禁止创建打印视图");
  }
  doc.open();
  doc.write(html);
  doc.close();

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
    win.focus();
    win.print();
    setTimeout(() => iframe.remove(), 60_000);
  });
}
