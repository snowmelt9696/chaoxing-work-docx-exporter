import { BorderStyle, Paragraph, ShadingType, TextRun, UnderlineType } from "docx";
import { computeBlankUnderscores, convertQuestionToCloze } from "./cloze-transform.js";
import { getLayoutMetrics } from "./docx-compact.js";
import { buildMultilineRuns, createOptionParagraph } from "./docx-layout.js";
import { createDataTableBlock } from "./docx-table.js";
import { BODY_FONT, COLORS, FONT_SIZES, INDENTS, LINE_SPACING } from "./docx-theme.js";

const CLOZE_INLINE_COLOR = "B91C1C";
const NEGATIVE_BADGE_COLOR = "C81E1E";

function buildClozeInlineRuns(seg, fontSize) {
  const style = {
    size: fontSize,
    bold: true,
    color: CLOZE_INLINE_COLOR,
    underline: { type: UnderlineType.SINGLE, color: CLOZE_INLINE_COLOR }
  };
  return [
    new TextRun({ text: " ", font: BODY_FONT, size: fontSize }),
    ...buildMultilineRuns(seg.text, style, seg.runs ?? null),
    new TextRun({ text: " ", font: BODY_FONT, size: fontSize })
  ];
}

function buildClozeBlankRuns(seg, fontSize) {
  const line = computeBlankUnderscores(seg.text);
  return [
    new TextRun({
      text: ` ${line} `,
      font: BODY_FONT,
      size: fontSize,
      color: COLORS.inkMuted
    })
  ];
}

function createClozeSentenceParagraph(cloze, { answerMode, afterSpacing, fontSize, lineSpacing }) {
  const children = [
    new TextRun({
      text: `${cloze.number}. `,
      font: BODY_FONT,
      size: fontSize,
      bold: true,
      color: COLORS.inkAccent
    })
  ];

  if (cloze.isNegative) {
    children.push(
      new TextRun({
        text: "[排除] ",
        font: BODY_FONT,
        size: fontSize,
        bold: true,
        color: NEGATIVE_BADGE_COLOR
      })
    );
  }

  for (const seg of cloze.segments) {
    if (seg.kind === "text") {
      children.push(
        ...buildMultilineRuns(seg.text, { size: fontSize, color: COLORS.inkPrimary }, seg.runs ?? null)
      );
    } else if (!seg.block) {
      children.push(
        ...(answerMode === "inline"
          ? buildClozeInlineRuns(seg, fontSize)
          : buildClozeBlankRuns(seg, fontSize))
      );
    }
  }

  return new Paragraph({
    indent: { left: INDENTS.titleHanging, hanging: INDENTS.titleHanging },
    spacing: { after: afterSpacing, line: lineSpacing },
    children
  });
}

function createClozeBlockAnswerParagraph(seg, { answerMode, afterSpacing, fontSize, lineSpacing }) {
  const isInline = answerMode === "inline";
  return new Paragraph({
    indent: { left: INDENTS.answerLeft },
    spacing: { before: 50, after: afterSpacing, line: lineSpacing },
    border: {
      left: {
        style: BorderStyle.SINGLE,
        size: 10,
        color: isInline ? CLOZE_INLINE_COLOR : COLORS.ruleLight,
        space: 8
      }
    },
    shading: {
      type: ShadingType.CLEAR,
      color: "auto",
      fill: isInline ? "FEF2F2" : "F8FAFC"
    },
    children: isInline
      ? [
          new TextRun({
            text: "要点：",
            font: BODY_FONT,
            size: fontSize - 2,
            bold: true,
            color: CLOZE_INLINE_COLOR
          }),
          ...buildMultilineRuns(
            seg.text,
            { size: fontSize - 2, color: COLORS.inkPrimary },
            seg.runs ?? null
          )
        ]
      : [
          new TextRun({
            text: "作答要点：________________________________________________",
            font: BODY_FONT,
            size: fontSize - 2,
            color: COLORS.inkMuted
          })
        ]
  });
}

function createClozeNoteParagraph(note, afterSpacing, lineSpacing) {
  return new Paragraph({
    indent: { left: INDENTS.answerLeft },
    spacing: { before: 20, after: afterSpacing, line: lineSpacing },
    children: [
      new TextRun({
        text: `注：${note}`,
        font: BODY_FONT,
        size: FONT_SIZES.footer + 2,
        italics: true,
        color: COLORS.inkMuted
      })
    ]
  });
}

export function buildClozeQuestionParagraphs({
  question,
  config,
  isLastQuestion,
  buildImageParagraphs
}) {
  const metrics = getLayoutMetrics(config.compactLayout);
  const cloze = convertQuestionToCloze(question, {
    useCorrectMyAnswerFallback: config.useCorrectMyAnswerFallback,
    highlightKeywords: config.highlightKeywords
  });

  const blockSegs = cloze.segments.filter((s) => s.kind === "cloze" && s.block);
  const tableBlocks = (cloze.titleTables ?? [])
    .map((tbl) => createDataTableBlock(tbl, { compactLayout: config.compactLayout }))
    .filter(Boolean);
  const imgParagraphs = buildImageParagraphs(question.titleImages);
  const optionParagraphs = cloze.keepOptions
    ? cloze.optionItems.flatMap((item) => [
        createOptionParagraph(item, {
          afterSpacing: metrics.optionAfter,
          fontSize: metrics.optionSize,
          lineSpacing: metrics.lineSpacing
        }),
        ...buildImageParagraphs(item.images)
      ])
    : [];

  const tailCount = blockSegs.length + tableBlocks.length + imgParagraphs.length + optionParagraphs.length + (cloze.note ? 1 : 0);
  const finalGap = isLastQuestion ? 0 : metrics.questionGap;

  const paragraphs = [
    createClozeSentenceParagraph(cloze, {
      answerMode: config.answerMode,
      afterSpacing: tailCount > 0 ? metrics.titleAfter : finalGap,
      fontSize: metrics.titleSize,
      lineSpacing: metrics.lineSpacing
    }),
    ...tableBlocks,
    ...imgParagraphs,
    ...optionParagraphs
  ];

  blockSegs.forEach((seg, idx) => {
    const isVeryLast = idx === blockSegs.length - 1 && !cloze.note;
    paragraphs.push(
      createClozeBlockAnswerParagraph(seg, {
        answerMode: config.answerMode,
        afterSpacing: isVeryLast ? finalGap : metrics.optionAfter,
        fontSize: metrics.titleSize,
        lineSpacing: metrics.lineSpacing
      })
    );
  });

  if (cloze.note) {
    paragraphs.push(createClozeNoteParagraph(cloze.note, finalGap, metrics.lineSpacing));
  }

  // 为文末答案表提供展开后的精准挖空答案文本
  const endQuestion = cloze.hasAnswer
    ? {
        ...question,
        answer: cloze.answerText,
        answerCompact: cloze.answerCompact,
        answerRuns: null
      }
    : question;

  return { paragraphs, endQuestion };
}
