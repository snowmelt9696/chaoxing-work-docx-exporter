import { Document, ImageRun, Packer, Paragraph } from "docx";
import {
  IMAGE_INDENT,
  LINE_SPACING,
  OPTION_AFTER_SPACING,
  PAGE_HEIGHT,
  PAGE_MARGIN_X,
  PAGE_MARGIN_Y,
  PAGE_WIDTH,
  QUESTION_GAP_AFTER,
  TITLE_AFTER_SPACING,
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
import { filterAndOrderQuestions } from "./question-filter.js";
import { sanitizeFilename } from "./text-utils.js";

const REVOKE_URL_DELAY_MS = 60_000;
const ANSWER_MODE_SUFFIX = {
  inline: "含答案",
  end: "文末答案",
  none: "无答案"
};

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
    wrongOnly: Boolean(options?.wrongOnly),
    typeScope: options?.typeScope ?? "all",
    allowedTypes: options?.allowedTypes ?? null,
    shuffle: Boolean(options?.shuffle),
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
  const specs = [
    {
      type: "title",
      number: question.number,
      title: question.title,
      titleRuns: question.titleRuns ?? null,
      after: TITLE_AFTER_SPACING
    },
    ...buildImageSpecs(question.titleImages, config.imageMap, IMAGE_INDENT)
  ];

  for (const item of getNormalizedOptionItems(question)) {
    specs.push({ type: "option", item, after: OPTION_AFTER_SPACING });
    specs.push(...buildImageSpecs(item.images, config.imageMap, IMAGE_INDENT * 2));
  }

  if (config.answerMode === "inline") {
    const resolved = resolveQuestionAnswer(question, config.useCorrectMyAnswerFallback);
    if (resolved) {
      specs.push({ type: "answer", resolved, after: QUESTION_GAP_AFTER });
    }
  }

  return specs;
}

function renderSpecParagraph(spec, { afterSpacing }) {
  if (spec.type === "title") {
    return createQuestionTitleParagraph(spec.number, spec.title, {
      afterSpacing,
      titleRuns: spec.titleRuns
    });
  }
  if (spec.type === "option") {
    return createOptionParagraph(spec.item, { afterSpacing });
  }
  if (spec.type === "answer") {
    return createInlineAnswerParagraph(spec.resolved, { afterSpacing });
  }
  if (spec.type === "placeholder") {
    return createPlaceholderParagraph(spec.text, {
      indentLeft: spec.indentLeft,
      afterSpacing
    });
  }

  return new Paragraph({
    indent: { left: spec.indentLeft },
    spacing: { before: 50, after: afterSpacing, line: LINE_SPACING },
    children: [
      new ImageRun({
        type: spec.resolved.type,
        data: spec.resolved.data,
        transformation: {
          width: spec.resolved.width,
          height: spec.resolved.height
        }
      })
    ]
  });
}

function renderQuestionParagraphs(question, config, isLastQuestion) {
  const specs = buildQuestionBlockSpecs(question, config);
  const lastIndex = specs.length - 1;

  return specs.map((spec, index) => {
    const isLast = index === lastIndex;
    const afterSpacing = isLast
      ? isLastQuestion
        ? 0
        : QUESTION_GAP_AFTER
      : (spec.after ?? OPTION_AFTER_SPACING);

    return renderSpecParagraph(spec, { afterSpacing });
  });
}

function groupQuestionsForRender(questions) {
  const groups = [];
  const byType = new Map();

  for (const question of questions) {
    const key = question.type || "未识别题型";
    if (!byType.has(key)) {
      const bucket = { type: key, items: [] };
      byType.set(key, bucket);
      groups.push(bucket);
    }
    byType.get(key).items.push(question);
  }
  return groups;
}

export function buildExportFilename(work, answerMode = "inline", extra = false) {
  const wrongOnly = typeof extra === "boolean" ? extra : Boolean(extra?.wrongOnly);
  const shuffle = typeof extra === "object" && Boolean(extra?.shuffle);
  const suffix = ANSWER_MODE_SUFFIX[answerMode] ?? ANSWER_MODE_SUFFIX.inline;
  const fallbackBase =
    work.courseName && work.workName && work.courseName !== work.workName
      ? `${work.courseName}-${work.workName}`
      : work.workName || work.courseName || "学习通作业";
  const baseName = sanitizeFilename(work.documentTitle || fallbackBase);
  const tags = `${wrongOnly ? "-错题本" : ""}${shuffle ? "-乱序模拟" : ""}`;
  return `${baseName}${tags}-${suffix}.docx`;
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
    : groupQuestionsForRender(questions);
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
        if (question.sharedContext.text) {
          children.push(createSharedContextParagraph(question.sharedContext));
        }
        for (const imgSpec of buildImageSpecs(question.sharedContext.images, config.imageMap, 0)) {
          children.push(renderSpecParagraph(imgSpec, { afterSpacing: TITLE_AFTER_SPACING }));
        }
      }
      renderedCount += 1;
      const numberedQuestion = { ...question, number: renderedCount };
      orderedQuestions.push(numberedQuestion);
      const isLastQuestion = isFinalWork && renderedCount === questions.length;
      children.push(...renderQuestionParagraphs(numberedQuestion, config, isLastQuestion));
    }
  });

  return { children, orderedQuestions, config };
}

export async function packDocumentChildren(children, { title = "" } = {}) {
  const document = new Document({
    creator: "snowmelt",
    ...(title ? { title } : {}),
    sections: [
      {
        properties: {
          page: {
            size: { width: PAGE_WIDTH, height: PAGE_HEIGHT },
            margin: {
              top: PAGE_MARGIN_Y,
              right: PAGE_MARGIN_X,
              bottom: PAGE_MARGIN_Y,
              left: PAGE_MARGIN_X
            }
          }
        },
        footers: {
          default: createPageFooter()
        },
        children
      }
    ]
  });

  return Packer.toBlob(document);
}

export async function createDocumentBlob(work, options = {}) {
  const { children, orderedQuestions, config } = buildWorkBodyBlocks(work, options, {
    isFinalWork: true
  });

  if (config.answerMode === "end") {
    children.push(...buildEndAnswerSection(orderedQuestions, config.useCorrectMyAnswerFallback));
  }

  return packDocumentChildren(children, { title: work?.documentTitle || "" });
}

export async function downloadWorkDocument(work, options = {}) {
  const config = normalizeExportOptions(options);
  const blob = await createDocumentBlob(work, config);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = buildExportFilename(work, config.answerMode, {
    wrongOnly: config.wrongOnly,
    shuffle: config.shuffle
  });
  link.style.display = "none";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_URL_DELAY_MS);
}
