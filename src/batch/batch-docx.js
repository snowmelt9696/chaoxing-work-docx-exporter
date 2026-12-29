import { Paragraph, TextRun } from "docx";
import JSZip from "jszip";
import { triggerBlobDownload } from "../shared/browser-io.js";
import { buildFilenameTags, getAnswerModeSuffix } from "../shared/export-config.js";
import { buildEndAnswerSection as buildAnswerBlocks } from "../content/docx-answers.js";
import {
  buildExportFilename,
  buildWorkBodyBlocks,
  createDocumentBlob,
  packDocumentChildren
} from "../content/docx-export.js";
import {
  createChapterHeading,
  createQuestionTitleParagraph,
  createSectionHeading
} from "../content/docx-layout.js";
import { BODY_FONT, COLORS, FONT_SIZES, HEADING_FONT, LINE_SPACING } from "../content/docx-theme.js";
import { sanitizeFilename } from "../content/text-utils.js";

export { triggerBlobDownload };

function normalizeFlags(flags) {
  if (typeof flags === "boolean") return { wrongOnly: flags, shuffle: false, clozeMode: false };
  return {
    wrongOnly: Boolean(flags?.wrongOnly),
    shuffle: Boolean(flags?.shuffle),
    clozeMode: Boolean(flags?.clozeMode)
  };
}

export function buildMergedFilename(courseName, workCount, answerMode = "inline", flags = false) {
  const base = sanitizeFilename(courseName || "学习通课程");
  const { wrongOnly, shuffle, clozeMode } = normalizeFlags(flags);
  const tag = `${wrongOnly ? "错题本" : "合集"}${buildFilenameTags({ shuffle, clozeMode })}`;
  return `${base}-${tag}(${workCount}份)-${getAnswerModeSuffix(answerMode)}.docx`;
}

export function buildBatchZipFilename(courseName, workCount, answerMode = "inline", flags = false) {
  const base = sanitizeFilename(courseName || "学习通课程");
  const { wrongOnly, shuffle, clozeMode } = normalizeFlags(flags);
  const tag = `${wrongOnly ? "错题批量" : "批量导出"}${buildFilenameTags({ shuffle, clozeMode })}`;
  return `${base}-${tag}(${workCount}份)-${getAnswerModeSuffix(answerMode)}.zip`;
}

function buildMergedEndAnswers(workEntries, useFallback) {
  const helperFns = { createSectionHeading, createQuestionTitleParagraph };
  const answerParagraphs = [];

  for (const { title, orderedQuestions } of workEntries) {
    const rawBlocks = buildAnswerBlocks(orderedQuestions, useFallback, helperFns);
    if (!rawBlocks.length) continue;

    const bodyOnly = rawBlocks.slice(1);
    answerParagraphs.push(
      createSectionHeading(title, {
        isFirst: answerParagraphs.length === 0,
        outlineLevel: 1
      }),
      ...bodyOnly
    );
  }

  if (!answerParagraphs.length) return [];
  return [
    createSectionHeading("参考答案", { pageBreakBefore: true, outlineLevel: 0 }),
    ...answerParagraphs
  ];
}

function createMergedBookletHeader(courseName, workCount, totalQuestions) {
  const titleText = `${courseName || "学习通题库"} · 题库合集`;
  return [
    new Paragraph({
      spacing: { before: 0, after: 60, line: LINE_SPACING },
      children: [
        new TextRun({ text: titleText, font: HEADING_FONT, size: 36, bold: true, color: COLORS.inkAccent })
      ]
    }),
    new Paragraph({
      spacing: { before: 0, after: 220, line: LINE_SPACING },
      children: [
        new TextRun({
          text: `共 ${workCount} 份 · 共 ${totalQuestions} 题`,
          font: BODY_FONT,
          size: FONT_SIZES.footer + 2,
          color: COLORS.inkMuted
        })
      ]
    })
  ];
}

export async function createMergedDocumentBlob(works, options = {}) {
  const answerMode = options.answerMode ?? "inline";
  const useFallback = Boolean(options.useCorrectMyAnswerFallback);
  const answerLettersOnly = Boolean(options.answerLettersOnly);
  const highlightKeywords = Boolean(options.highlightKeywords);
  const compactLayout = Boolean(options.compactLayout);
  const clozeMode = Boolean(options.clozeMode);
  const imageMap = options.imageMap ?? new Map();
  const totalQuestions = works.reduce((sum, w) => sum + (w.questions?.length ?? 0), 0);
  const children = works.length > 1
    ? createMergedBookletHeader(options.courseName, works.length, totalQuestions)
    : [];
  const answerEntries = [];

  works.forEach((work, index) => {
    const title = work.documentTitle || `作业 ${index + 1}`;
    children.push(createChapterHeading(title, { isFirst: index === 0 && works.length <= 1, outlineLevel: 0 }));

    const isFinalWork = index === works.length - 1;
    const { children: bodyBlocks, orderedQuestions } = buildWorkBodyBlocks(
      work,
      {
        answerMode,
        useCorrectMyAnswerFallback: useFallback,
        answerLettersOnly,
        highlightKeywords,
        compactLayout,
        clozeMode,
        imageMap
      },
      { isFinalWork, sectionOutlineLevel: 1 }
    );
    children.push(...bodyBlocks);
    answerEntries.push({ title, orderedQuestions });
  });

  if (answerMode === "end") {
    children.push(...buildMergedEndAnswers(answerEntries, useFallback));
  }

  return packDocumentChildren(children, {
    title: options.courseName || "学习通题库合集",
    compactLayout
  });
}

function buildUniqueZipEntryName(work, index, total, answerMode, usedNames) {
  const padWidth = String(total).length;
  const prefix = String(index + 1).padStart(Math.max(2, padWidth), "0");
  const rawName = `${prefix}-${buildExportFilename(work, answerMode)}`;
  if (!usedNames.has(rawName)) {
    usedNames.add(rawName);
    return rawName;
  }

  let seq = 2;
  const stem = rawName.replace(/\.docx$/i, "");
  while (usedNames.has(`${stem}-${seq}.docx`)) seq += 1;
  const uniqueName = `${stem}-${seq}.docx`;
  usedNames.add(uniqueName);
  return uniqueName;
}

export async function createBatchZipBlob(works, options = {}) {
  const answerMode = options.answerMode ?? "inline";
  const useFallback = Boolean(options.useCorrectMyAnswerFallback);
  const answerLettersOnly = Boolean(options.answerLettersOnly);
  const highlightKeywords = Boolean(options.highlightKeywords);
  const compactLayout = Boolean(options.compactLayout);
  const clozeMode = Boolean(options.clozeMode);
  const imageMap = options.imageMap ?? new Map();
  const onPackProgress = options.onPackProgress ?? null;

  const zip = new JSZip();
  const usedNames = new Set();

  for (let i = 0; i < works.length; i += 1) {
    const work = works[i];
    const blob = await createDocumentBlob(work, {
      answerMode,
      useCorrectMyAnswerFallback: useFallback,
      answerLettersOnly,
      highlightKeywords,
      compactLayout,
      clozeMode,
      imageMap
    });
    const entryName = buildUniqueZipEntryName(work, i, works.length, answerMode, usedNames);
    zip.file(entryName, await blob.arrayBuffer(), { compression: "STORE" });
    onPackProgress?.({ completed: i + 1, total: works.length });
    if (i > 0 && i % 4 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
  }

  return zip.generateAsync({ type: "blob", mimeType: "application/zip", compression: "STORE" });
}
