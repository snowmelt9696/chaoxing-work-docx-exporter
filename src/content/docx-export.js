import { Document, ImageRun, Packer, Paragraph } from "docx";
import { triggerBlobDownload } from "../shared/browser-io.js";
import { buildFilenameTags, getAnswerModeSuffix } from "../shared/export-config.js";
import { buildClozeQuestionParagraphs } from "./cloze-docx.js";
import {
  createOptionGridTable,
  getLayoutMetrics,
  getSectionPageProperties,
  scaleImageForLayout
} from "./docx-compact.js";
import {
  IMAGE_INDENT,
  LINE_SPACING,
  buildEndAnswerSection,
  createInlineAnswerParagraph,
  createOptionParagraph,
  createPageFooter,
  createPlaceholderParagraph,
  createQuestionTitleParagraph,
  createSectionHeading,
  createSharedContextParagraph,
  formatChineseIndex,
  resolveQuestionAnswer
} from "./docx-layout.js";
import { createDataTableBlock } from "./docx-table.js";
import { computeOptionColumns, highlightQuestionRuns } from "./highlight-utils.js";
import { filterAndOrderQuestions, groupQuestionsByType } from "./question-filter.js";
import { sanitizeFilename } from "./text-utils.js";

function normalizeExportOptions(options) {
  if (typeof options === "boolean") {
    return {
      answerMode: options ? "inline" : "none",
      useCorrectMyAnswerFallback: false,
      wrongOnly: false,
      imageMap: new Map()
    };
  }
  return {
    answerMode: options?.answerMode ?? "inline",
    useCorrectMyAnswerFallback: Boolean(options?.useCorrectMyAnswerFallback),
    answerLettersOnly: Boolean(options?.answerLettersOnly),
    wrongOnly: Boolean(options?.wrongOnly),
    skipNoAnswer: Boolean(options?.skipNoAnswer),
    typeScope: options?.typeScope ?? "all",
    allowedTypes: options?.allowedTypes ?? null,
    shuffle: Boolean(options?.shuffle),
    highlightKeywords: Boolean(options?.highlightKeywords),
    compactLayout: Boolean(options?.compactLayout),
    clozeMode: Boolean(options?.clozeMode),
    imageMap: options?.imageMap ?? new Map()
  };
}

function buildImageSpecs(images, imageMap, indentLeft) {
  const specs = [];
  for (const img of images ?? []) {
    const resolved = imageMap.get(img.src);
    if (resolved) {
      specs.push({ type: "image", resolved, indentLeft });
    } else {
      specs.push({
        type: "placeholder",
        text: img.alt ? `[图片：${img.alt}]` : "[图片]",
        indentLeft
      });
    }
  }
  return specs;
}

function getNormalizedOptionItems(question) {
  if (question.optionItems?.length) return question.optionItems;
  return (question.options ?? []).map((fullText) => ({ fullText, images: [] }));
}

function buildQuestionBlockSpecs(question, config) {
  const metrics = getLayoutMetrics(config.compactLayout);
  const hasTables = Boolean(question.titleTables?.length);
  const displayTitle = hasTables ? (question.titleNoTables ?? "") : question.title;
  const baseRuns = hasTables ? (question.titleNoTablesRuns ?? null) : (question.titleRuns ?? null);
  const titleRuns = config.highlightKeywords
    ? highlightQuestionRuns(displayTitle, baseRuns)
    : baseRuns;
  const specs = [
    { type: "title", number: question.number, title: displayTitle, titleRuns, after: metrics.titleAfter },
    ...(question.titleTables ?? []).map((table) => ({ type: "table", table, after: metrics.titleAfter })),
    ...buildImageSpecs(question.titleImages, config.imageMap, IMAGE_INDENT)
  ];

  const optionItems = getNormalizedOptionItems(question);
  const gridCols = computeOptionColumns(optionItems, { compactLayout: config.compactLayout });
  if (gridCols > 1) {
    specs.push({ type: "option-grid", items: optionItems, columns: gridCols, after: metrics.optionAfter });
  } else {
    for (const item of optionItems) {
      specs.push({ type: "option", item, after: metrics.optionAfter });
      specs.push(...buildImageSpecs(item.images, config.imageMap, IMAGE_INDENT * 2));
    }
  }

  if (config.answerMode === "inline") {
    const resolved = resolveQuestionAnswer(
      question,
      config.useCorrectMyAnswerFallback,
      config.answerLettersOnly
    );
    if (resolved) specs.push({ type: "answer", resolved, after: metrics.questionGap });
  }
  return specs;
}

function renderSpecParagraph(spec, { afterSpacing, compactLayout = false }) {
  const metrics = getLayoutMetrics(compactLayout);
  if (spec.type === "title") {
    return createQuestionTitleParagraph(spec.number, spec.title, {
      afterSpacing,
      titleRuns: spec.titleRuns,
      fontSize: metrics.titleSize,
      lineSpacing: metrics.lineSpacing
    });
  }
  if (spec.type === "table") return createDataTableBlock(spec.table, { compactLayout });
  if (spec.type === "option-grid") {
    return createOptionGridTable(spec.items, spec.columns);
  }
  if (spec.type === "option") {
    return createOptionParagraph(spec.item, {
      afterSpacing,
      fontSize: metrics.optionSize,
      lineSpacing: metrics.lineSpacing
    });
  }
  if (spec.type === "answer") return createInlineAnswerParagraph(spec.resolved, { afterSpacing });
  if (spec.type === "placeholder") {
    return createPlaceholderParagraph(spec.text, { indentLeft: spec.indentLeft, afterSpacing });
  }
  const dims = scaleImageForLayout(spec.resolved, compactLayout, spec.indentLeft > IMAGE_INDENT);
  return new Paragraph({
    indent: { left: spec.indentLeft },
    spacing: { before: 40, after: afterSpacing, line: LINE_SPACING },
    children: [new ImageRun({ type: spec.resolved.type, data: spec.resolved.data, transformation: dims })]
  });
}

function renderQuestionParagraphs(question, config, isLastQuestion) {
  const metrics = getLayoutMetrics(config.compactLayout);
  const specs = buildQuestionBlockSpecs(question, config);
  const lastIndex = specs.length - 1;

  return specs.map((spec, index) => {
    const isLast = index === lastIndex;
    const afterSpacing = isLast
      ? isLastQuestion
        ? 0
        : metrics.questionGap
      : (spec.after ?? metrics.optionAfter);
    return renderSpecParagraph(spec, { afterSpacing, compactLayout: config.compactLayout });
  }).filter(Boolean);
}

export function buildExportFilename(work, answerMode = "inline", extra = false) {
  const wrongOnly = typeof extra === "boolean" ? extra : Boolean(extra?.wrongOnly);
  const shuffle = typeof extra === "object" && Boolean(extra?.shuffle);
  const clozeMode = typeof extra === "object" && Boolean(extra?.clozeMode);
  const fallbackBase =
    work.courseName && work.workName && work.courseName !== work.workName
      ? `${work.courseName}-${work.workName}`
      : work.workName || work.courseName || "学习通作业";
  const baseName = sanitizeFilename(work.documentTitle || fallbackBase);
  const tags = buildFilenameTags({ wrongOnly, shuffle, clozeMode });
  return `${baseName}${tags}-${getAnswerModeSuffix(answerMode)}.docx`;
}

export function buildWorkBodyBlocks(
  work,
  options = {},
  { isFinalWork = true, sectionOutlineLevel = 0 } = {}
) {
  const config = normalizeExportOptions(options);
  const questions = filterAndOrderQuestions(work?.questions ?? [], config);
  const groups = config.shuffle
    ? [{ type: "模拟测验", items: questions }]
    : groupQuestionsByType(questions);
  const shouldShowSectionHeaders = !config.shuffle && groups.length > 1;
  const children = [];
  const orderedQuestions = [];

  let renderedCount = 0;
  let lastSharedId = "";
  groups.forEach((group, groupIndex) => {
    if (shouldShowSectionHeaders) {
      children.push(
        createSectionHeading(`${formatChineseIndex(groupIndex)}、${group.type}`, {
          isFirst: groupIndex === 0,
          outlineLevel: sectionOutlineLevel
        })
      );
    }

    for (const question of group.items) {
      if (question.sharedContext && question.sharedContext.id !== lastSharedId) {
        lastSharedId = question.sharedContext.id;
        const scText = question.sharedContext.tables?.length
          ? (question.sharedContext.textNoTables ?? "")
          : question.sharedContext.text;
        if (scText) children.push(createSharedContextParagraph({ ...question.sharedContext, text: scText }));
        for (const tbl of question.sharedContext.tables ?? []) {
          const block = createDataTableBlock(tbl, { compactLayout: config.compactLayout });
          if (block) children.push(block);
        }
        for (const imgSpec of buildImageSpecs(question.sharedContext.images, config.imageMap, 0)) {
          children.push(
            renderSpecParagraph(imgSpec, {
              afterSpacing: getLayoutMetrics(config.compactLayout).titleAfter,
              compactLayout: config.compactLayout
            })
          );
        }
      }
      renderedCount += 1;
      const numberedQuestion = { ...question, number: renderedCount };
      const isLastQuestion = isFinalWork && renderedCount === questions.length;
      if (config.clozeMode) {
        const { paragraphs, endQuestion } = buildClozeQuestionParagraphs({
          question: numberedQuestion,
          config,
          isLastQuestion,
          buildImageParagraphs: (imgs) =>
            buildImageSpecs(imgs, config.imageMap, IMAGE_INDENT).map((spec) =>
              renderSpecParagraph(spec, {
                afterSpacing: getLayoutMetrics(config.compactLayout).optionAfter,
                compactLayout: config.compactLayout
              })
            )
        });
        orderedQuestions.push(endQuestion);
        children.push(...paragraphs);
      } else {
        orderedQuestions.push(numberedQuestion);
        children.push(...renderQuestionParagraphs(numberedQuestion, config, isLastQuestion));
      }
    }
  });

  return { children, orderedQuestions, config };
}

export async function packDocumentChildren(children, { title = "", compactLayout = false } = {}) {
  const document = new Document({
    creator: "snowmelt",
    ...(title ? { title } : {}),
    sections: [{ properties: getSectionPageProperties(compactLayout), footers: { default: createPageFooter() }, children }]
  });
  return Packer.toBlob(document);
}

export async function createDocumentBlob(work, options = {}) {
  const { children, orderedQuestions, config } = buildWorkBodyBlocks(work, options, { isFinalWork: true });
  if (config.answerMode === "end") {
    children.push(...buildEndAnswerSection(orderedQuestions, config.useCorrectMyAnswerFallback));
  }
  return packDocumentChildren(children, { title: work?.documentTitle || "", compactLayout: config.compactLayout });
}

export async function downloadWorkDocument(work, options = {}) {
  const config = normalizeExportOptions(options);
  const blob = await createDocumentBlob(work, config);
  const filename = buildExportFilename(work, config.answerMode, {
    wrongOnly: config.wrongOnly,
    shuffle: config.shuffle,
    clozeMode: config.clozeMode
  });
  triggerBlobDownload(blob, filename);
}
