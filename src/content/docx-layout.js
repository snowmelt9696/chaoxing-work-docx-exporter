import {
  AlignmentType,
  BorderStyle,
  Footer,
  PageNumber,
  Paragraph,
  ShadingType,
  TextRun,
  UnderlineType
} from "docx";
import {
  buildEndAnswerSection as buildEndAnswers,
  resolveQuestionAnswer
} from "./docx-answers.js";
import {
  BODY_FONT,
  CHINESE_NUMERALS,
  COLORS,
  FONT_SIZES,
  HEADING_FONT,
  INDENTS,
  LINE_SPACING
} from "./docx-theme.js";

export { IMAGE_INDENT, LINE_SPACING } from "./docx-theme.js";
export { resolveQuestionAnswer };

export function formatChineseIndex(index) {
  return CHINESE_NUMERALS[index] ?? String(index + 1);
}

export function buildMultilineRuns(text, runStyle = {}, richRuns = null) {
  if (richRuns?.length) {
    const out = [];
    for (const seg of richRuns) {
      const parts = String(seg.text ?? "").split("\n");
      parts.forEach((part, idx) => {
        if (!part && idx === 0 && parts.length === 1) return;
        const hlStyle = seg.highlight
          ? { bold: true, color: "C81E1E", underline: { type: UnderlineType.SINGLE, color: "C81E1E" } }
          : {};
        out.push(
          new TextRun({
            text: part,
            font: BODY_FONT,
            size: FONT_SIZES.title,
            color: COLORS.inkPrimary,
            ...(idx > 0 ? { break: 1 } : {}),
            ...(seg.superScript ? { superScript: true } : {}),
            ...(seg.subScript ? { subScript: true } : {}),
            ...(seg.italics ? { italics: true } : {}),
            ...(seg.underline ? { underline: { type: UnderlineType.SINGLE } } : {}),
            ...runStyle,
            ...(seg.accentBold ? { bold: true, color: COLORS.inkAccent } : {}),
            ...hlStyle
          })
        );
      });
    }
    return out;
  }

  const lines = String(text ?? "").split("\n");
  return lines.map(
    (line, index) =>
      new TextRun({
        text: line,
        font: BODY_FONT,
        size: FONT_SIZES.title,
        color: COLORS.inkPrimary,
        ...(index > 0 ? { break: 1 } : {}),
        ...runStyle
      })
  );
}

export function createSharedContextParagraph(sharedContext) {
  const label = sharedContext.label || "【共用材料】";
  const bodyText = sharedContext.label ? `\n${sharedContext.text}` : sharedContext.text;
  const bodyRuns = sharedContext.runs?.length
    ? (sharedContext.label ? [{ text: "\n" }, ...sharedContext.runs] : sharedContext.runs)
    : null;
  return new Paragraph({
    spacing: { before: 100, after: 110, line: LINE_SPACING },
    border: {
      left: { style: BorderStyle.SINGLE, size: 10, color: "64748B", space: 8 }
    },
    shading: { type: ShadingType.CLEAR, color: "auto", fill: "F8FAFC" },
    children: [
      new TextRun({
        text: label,
        font: HEADING_FONT,
        size: FONT_SIZES.answer,
        bold: true,
        color: COLORS.inkAccent
      }),
      ...buildMultilineRuns(
        bodyText,
        { size: FONT_SIZES.option, color: COLORS.inkPrimary },
        bodyRuns
      )
    ]
  });
}

export function createChapterHeading(text, { isFirst = false, outlineLevel = 0 } = {}) {
  return new Paragraph({
    outlineLevel,
    spacing: {
      before: isFirst ? 0 : 320,
      after: 180,
      line: LINE_SPACING
    },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 10, color: COLORS.inkAccent, space: 6 }
    },
    children: [
      new TextRun({
        text,
        font: HEADING_FONT,
        size: 30,
        bold: true,
        color: COLORS.inkAccent
      })
    ]
  });
}

export function createSectionHeading(
  text,
  { isFirst = false, pageBreakBefore = false, outlineLevel = 0 } = {}
) {
  return new Paragraph({
    outlineLevel,
    pageBreakBefore,
    spacing: {
      before: pageBreakBefore || isFirst ? 0 : 240,
      after: 150,
      line: LINE_SPACING
    },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 6, color: COLORS.ruleLight, space: 4 }
    },
    children: [
      new TextRun({
        text,
        font: HEADING_FONT,
        size: FONT_SIZES.section,
        bold: true,
        color: COLORS.inkAccent
      })
    ]
  });
}

export function createQuestionTitleParagraph(
  number,
  title,
  { afterSpacing, titleRuns = null, fontSize = FONT_SIZES.title, lineSpacing = LINE_SPACING }
) {
  const children = [
    new TextRun({
      text: title ? `${number}. ` : `${number}.`,
      font: BODY_FONT,
      size: fontSize,
      bold: true,
      color: COLORS.inkAccent
    }),
    ...(title
      ? buildMultilineRuns(title, { size: fontSize, color: COLORS.inkPrimary }, titleRuns)
      : [])
  ];

  return new Paragraph({
    indent: { left: INDENTS.titleHanging, hanging: INDENTS.titleHanging },
    spacing: { after: afterSpacing, line: lineSpacing },
    children
  });
}

export function createOptionParagraph(
  item,
  { afterSpacing, fontSize = FONT_SIZES.option, lineSpacing = LINE_SPACING }
) {
  const match = !item.label ? String(item.fullText ?? "").match(/^([A-J])\.\s*(.*)$/i) : null;
  const label = item.label || match?.[1] || "";
  const body = item.label ? item.text : (match?.[2] ?? item.fullText ?? "");

  const children = label
    ? [
        new TextRun({
          text: body ? `${label}. ` : `${label}.`,
          font: BODY_FONT,
          size: fontSize,
          bold: true,
          color: COLORS.inkAccent
        }),
        ...(body
          ? buildMultilineRuns(
              body,
              { size: fontSize, color: COLORS.inkOption },
              item.textRuns ?? null
            )
          : [])
      ]
    : buildMultilineRuns(item.fullText, { size: fontSize, color: COLORS.inkOption });

  return new Paragraph({
    indent: { left: INDENTS.optionLeft, hanging: INDENTS.optionHanging },
    spacing: { after: afterSpacing, line: lineSpacing },
    children
  });
}

export function createPlaceholderParagraph(text, { indentLeft, afterSpacing }) {
  return new Paragraph({
    indent: { left: indentLeft },
    spacing: { before: 40, after: afterSpacing, line: LINE_SPACING },
    children: [
      new TextRun({
        text,
        font: BODY_FONT,
        size: FONT_SIZES.answer,
        italics: true,
        color: COLORS.inkMuted
      })
    ]
  });
}

export function createInlineAnswerParagraph(resolved, { afterSpacing }) {
  const isFallback = resolved.isFallback;
  const label = isFallback ? "参考答案：" : "正确答案：";

  return new Paragraph({
    indent: { left: INDENTS.answerLeft },
    spacing: { before: 70, after: afterSpacing, line: LINE_SPACING },
    border: {
      left: {
        style: BorderStyle.SINGLE,
        size: 12,
        color: isFallback ? COLORS.fallbackBorder : COLORS.answerBorder,
        space: 8
      }
    },
    shading: {
      type: ShadingType.CLEAR,
      color: "auto",
      fill: isFallback ? COLORS.fallbackFill : COLORS.answerFill
    },
    children: [
      new TextRun({
        text: label,
        font: BODY_FONT,
        size: FONT_SIZES.answer,
        bold: true,
        color: isFallback ? COLORS.inkFallback : COLORS.inkAnswer
      }),
      ...buildMultilineRuns(
        resolved.inline,
        {
          size: FONT_SIZES.answer,
          color: COLORS.inkPrimary
        },
        resolved.inlineRuns ?? null
      )
    ]
  });
}

export function createPageFooter() {
  const style = { font: BODY_FONT, size: FONT_SIZES.footer, color: COLORS.inkMuted };
  return new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({ text: "第 ", ...style }),
          new TextRun({ children: [PageNumber.CURRENT], ...style }),
          new TextRun({ text: " 页 / 共 ", ...style }),
          new TextRun({ children: [PageNumber.TOTAL_PAGES], ...style }),
          new TextRun({ text: " 页", ...style })
        ]
      })
    ]
  });
}

export function buildEndAnswerSection(questions, useFallback) {
  return buildEndAnswers(questions, useFallback, {
    createSectionHeading,
    createQuestionTitleParagraph
  });
}
