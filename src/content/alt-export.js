import {
  convertQuestionToCloze,
  formatClozeAnkiText,
  formatClozeMarkdownLine,
  formatClozePlainLine
} from "./cloze-transform.js";
import { resolveQuestionAnswer } from "./docx-answers.js";
import { filterAndOrderQuestions } from "./question-filter.js";
import { sanitizeFilename } from "./text-utils.js";

const REVOKE_URL_DELAY_MS = 60_000;
const MODE_SUFFIX = { inline: "含答案", end: "文末答案", none: "无答案" };

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function renderRunsToHtml(text, runs) {
  if (!runs?.length) return escapeHtml(text).replace(/\n/g, "<br>");
  return runs
    .map((seg) => {
      let chunk = escapeHtml(seg.text).replace(/\n/g, "<br>");
      if (seg.superScript) chunk = `<sup>${chunk}</sup>`;
      if (seg.subScript) chunk = `<sub>${chunk}</sub>`;
      if (seg.italics) chunk = `<i>${chunk}</i>`;
      if (seg.underline) chunk = `<u>${chunk}</u>`;
      return chunk;
    })
    .join("");
}

function renderRunsToMarkdown(text, runs) {
  if (!runs?.length) return String(text ?? "");
  return runs
    .map((seg) => {
      let chunk = String(seg.text ?? "");
      if (seg.superScript) chunk = `<sup>${chunk}</sup>`;
      if (seg.subScript) chunk = `<sub>${chunk}</sub>`;
      if (seg.italics) chunk = `*${chunk}*`;
      if (seg.underline) chunk = `<u>${chunk}</u>`;
      return chunk;
    })
    .join("");
}

function filterQuestions(work, options) {
  return filterAndOrderQuestions(work?.questions ?? [], options);
}

function formatSingleWorkMarkdown(work, options, includeTitle) {
  const { answerMode = "inline", useCorrectMyAnswerFallback = false, clozeMode = false } = options;
  const questions = filterQuestions(work, options);
  const lines = [];
  if (includeTitle && work.documentTitle) {
    lines.push(`## ${work.documentTitle}`, "");
  }

  let lastSharedId = "";
  const endAnswers = [];
  for (const q of questions) {
    if (q.sharedContext && q.sharedContext.id !== lastSharedId) {
      lastSharedId = q.sharedContext.id;
      lines.push(`> **【共用材料】** ${renderRunsToMarkdown(q.sharedContext.text, q.sharedContext.runs)}`, "");
    }
    if (clozeMode) {
      const clz = convertQuestionToCloze(q, { useCorrectMyAnswerFallback });
      lines.push(formatClozeMarkdownLine(clz, answerMode));
      if (answerMode === "end" && clz.hasAnswer) endAnswers.push(`${q.number}. ${clz.answerCompact}`);
      lines.push("");
      continue;
    }
    const titleMd = renderRunsToMarkdown(q.title, q.titleRuns);
    lines.push(`**${q.number}.** ${titleMd}`);
    for (const opt of q.optionItems ?? []) {
      const optBody = renderRunsToMarkdown(opt.text, opt.textRuns);
      lines.push(`- **${opt.label}.** ${optBody}`);
    }
    const resolved = answerMode === "none" ? null : resolveQuestionAnswer(q, useCorrectMyAnswerFallback);
    if (answerMode === "inline" && resolved) {
      const prefix = resolved.isFallback ? "参考答案" : "正确答案";
      lines.push(`> **${prefix}：** ${renderRunsToMarkdown(resolved.inline, resolved.inlineRuns)}`);
    } else if (answerMode === "end" && resolved) {
      endAnswers.push(`${q.number}. ${resolved.compact}`);
    }
    lines.push("");
  }

  if (answerMode === "end" && endAnswers.length) {
    lines.push("### 参考答案", "", endAnswers.join("　　"), "");
  }
  return lines.join("\n").trim();
}

export function formatWorkMarkdown(work, options = {}) {
  const heading = work?.documentTitle ? `# ${work.documentTitle}\n\n` : "";
  return `${heading}${formatSingleWorkMarkdown(work, options, false)}\n`;
}

export function formatBatchMarkdown(works, courseName, options = {}) {
  const blocks = [`# ${courseName || "学习通课程"}`, ""];
  for (const work of works) {
    const section = formatSingleWorkMarkdown(work, options, true);
    if (section) blocks.push(section, "");
  }
  return `${blocks.join("\n").trim()}\n`;
}

function cleanTsvField(html) {
  return String(html ?? "").replace(/\t/g, "    ").replace(/\r?\n/g, "<br>");
}

function sanitizeAnkiTag(rawTag) {
  return String(rawTag ?? "")
    .split("::")
    .map((seg) => sanitizeFilename(seg).replace(/\s+/g, "_"))
    .filter(Boolean)
    .join("::");
}

function formatWorkAnkiLines(work, options, tagPrefix = "") {
  const { useCorrectMyAnswerFallback = false, clozeMode = false } = options;
  const questions = filterQuestions(work, options);
  const tagBase = sanitizeAnkiTag(tagPrefix || work.documentTitle || "学习通");
  const rows = [];

  for (const q of questions) {
    const typeTag = (q.type || "题目").replace(/\s+/g, "_");
    if (clozeMode) {
      const clz = convertQuestionToCloze(q, { useCorrectMyAnswerFallback });
      const front = formatClozeAnkiText(clz, escapeHtml);
      const extraParts = [];
      if (q.sharedContext?.text) {
        extraParts.push(`<b>【共用材料】</b>${renderRunsToHtml(q.sharedContext.text, q.sharedContext.runs)}`);
      }
      if (clz.note) extraParts.push(`<i>注：${escapeHtml(clz.note)}</i>`);
      const tags = [tagBase, typeTag, "Cloze", ...(q.isMyAnswerWrong ? ["错题"] : [])].join(" ");
      rows.push(`${cleanTsvField(front)}\t${cleanTsvField(extraParts.join("<br>"))}\t${tags}`);
      continue;
    }
    const frontParts = [];
    if (q.sharedContext?.text) {
      frontParts.push(`<div><b>【共用材料】</b>${renderRunsToHtml(q.sharedContext.text, q.sharedContext.runs)}</div>`);
    }
    frontParts.push(`<div><b>${q.number}. </b>${renderRunsToHtml(q.title, q.titleRuns)}</div>`);
    for (const opt of q.optionItems ?? []) {
      frontParts.push(`<div><b>${escapeHtml(opt.label)}.</b> ${renderRunsToHtml(opt.text, opt.textRuns)}</div>`);
    }

    const resolved = resolveQuestionAnswer(q, useCorrectMyAnswerFallback);
    const back = resolved
      ? renderRunsToHtml(resolved.inline, resolved.inlineRuns)
      : "（未提供标准答案）";
    const tags = [tagBase, typeTag, ...(q.isMyAnswerWrong ? ["错题"] : [])].join(" ");
    rows.push(`${cleanTsvField(frontParts.join(""))}\t${cleanTsvField(back)}\t${tags}`);
  }
  return rows;
}

export function formatWorkAnkiTsv(work, options = {}) {
  const header = "#separator:tab\n#html:true\n#tags column:3\n";
  return `${header}${formatWorkAnkiLines(work, options).join("\n")}\n`;
}

export function formatBatchAnkiTsv(works, courseName, options = {}) {
  const header = "#separator:tab\n#html:true\n#tags column:3\n";
  const allRows = [];
  for (const work of works) {
    const tag = [courseName, work.documentTitle].filter(Boolean).join("::");
    allRows.push(...formatWorkAnkiLines(work, options, tag));
  }
  return `${header}${allRows.join("\n")}\n`;
}

export function formatWorkPlainText(work, options = {}) {
  const { answerMode = "inline", useCorrectMyAnswerFallback = false, clozeMode = false } = options;
  const questions = filterQuestions(work, options);
  const lines = [];
  let lastSharedId = "";
  const endAnswers = [];

  for (const q of questions) {
    if (q.sharedContext && q.sharedContext.id !== lastSharedId) {
      lastSharedId = q.sharedContext.id;
      lines.push(`【共用材料】${q.sharedContext.text}`, "");
    }
    if (clozeMode) {
      const clz = convertQuestionToCloze(q, { useCorrectMyAnswerFallback });
      lines.push(formatClozePlainLine(clz, answerMode));
      if (answerMode === "end" && clz.hasAnswer) endAnswers.push(`${q.number}. ${clz.answerCompact}`);
      lines.push("");
      continue;
    }
    lines.push(`${q.number}. ${q.title}`);
    for (const opt of q.options ?? []) lines.push(`  ${opt}`);
    const resolved = answerMode === "none" ? null : resolveQuestionAnswer(q, useCorrectMyAnswerFallback);
    if (answerMode === "inline" && resolved) {
      lines.push(`${resolved.isFallback ? "参考答案" : "正确答案"}：${resolved.inline}`);
    } else if (answerMode === "end" && resolved) {
      endAnswers.push(`${q.number}. ${resolved.compact}`);
    }
    lines.push("");
  }

  if (answerMode === "end" && endAnswers.length) {
    lines.push("参考答案", endAnswers.join("  "));
  }
  return lines.join("\n").trim();
}

export function buildAltExportFilename(baseTitle, { answerMode = "inline", wrongOnly = false, shuffle = false, clozeMode = false, kind = "markdown", workCount = 0 } = {}) {
  const base = sanitizeFilename(baseTitle || "学习通题库");
  const countTag = workCount > 0 ? `(${workCount}份)` : "";
  const tags = `${wrongOnly ? "-错题本" : ""}${shuffle ? "-乱序模拟" : ""}`;
  if (kind === "anki") return `${base}${tags}${clozeMode ? "-挖空" : ""}${countTag}-Anki记忆卡.txt`;
  const suffix = MODE_SUFFIX[answerMode] ?? MODE_SUFFIX.inline;
  return `${base}${tags}${clozeMode ? "-挖空速背" : ""}${countTag}-${suffix}.md`;
}

export function triggerTextDownload(text, filename, mimeType = "text/plain;charset=utf-8") {
  const content = mimeType.includes("text/plain") ? `\uFEFF${text}` : text;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_URL_DELAY_MS);
}
