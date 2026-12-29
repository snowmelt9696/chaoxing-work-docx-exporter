import {
  BorderStyle,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  WidthType
} from "docx";
import {
  BODY_FONT,
  COLORS,
  FONT_SIZES,
  LINE_SPACING,
  NO_BORDER
} from "./docx-theme.js";

const SHORT_ANSWER_MAX_LEN = 6;
const ANSWER_TABLE_COLS = 5;
const CHOICE_LETTERS_ONLY = /^(?:[A-J]+|(?:[（(]\d+[）)]\s*[A-J]+(?:[\s；;、,，]+|$))+)$/i;

export function resolveQuestionAnswer(question, useFallback, answerLettersOnly = false) {
  const format = (inline, inlineRuns, compact, isFallback) => {
    const compactText = String(compact ?? "").trim();
    const lettersOnly = Boolean(answerLettersOnly) && CHOICE_LETTERS_ONLY.test(compactText);
    return {
      inline: lettersOnly ? compactText.toUpperCase() : inline,
      inlineRuns: lettersOnly ? null : inlineRuns,
      compact,
      isFallback
    };
  };
  if (question.answer) {
    return format(question.answer, question.answerRuns ?? null, question.answerCompact || question.answer, false);
  }
  if (useFallback && question.isMyAnswerCorrect && question.myAnswer) {
    return format(question.myAnswer, question.myAnswerRuns ?? null, question.myAnswerCompact || question.myAnswer, true);
  }
  return null;
}

function buildAnswerCell(entry) {
  return new TableCell({
    width: { size: 20, type: WidthType.PERCENTAGE },
    margins: { top: 70, bottom: 70, left: 80, right: 80 },
    borders: {
      top: NO_BORDER,
      left: NO_BORDER,
      right: NO_BORDER,
      bottom: { style: BorderStyle.SINGLE, size: 4, color: COLORS.ruleSubtle }
    },
    children: [
      new Paragraph({
        spacing: { after: 0, line: LINE_SPACING },
        children: entry
          ? [
              new TextRun({
                text: `${entry.number}. `,
                font: BODY_FONT,
                size: FONT_SIZES.answer,
                bold: true,
                color: COLORS.inkAccent
              }),
              new TextRun({
                text: entry.resolved.compact,
                font: BODY_FONT,
                size: FONT_SIZES.answer,
                bold: true,
                color: COLORS.inkAnswer
              })
            ]
          : []
      })
    ]
  });
}

function buildCompactAnswerTable(shortEntries) {
  const rows = [];
  for (let i = 0; i < shortEntries.length; i += ANSWER_TABLE_COLS) {
    const slice = shortEntries.slice(i, i + ANSWER_TABLE_COLS);
    const cells = Array.from({ length: ANSWER_TABLE_COLS }, (_, idx) => buildAnswerCell(slice[idx]));
    rows.push(new TableRow({ children: cells, cantSplit: true }));
  }

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: {
      top: NO_BORDER,
      bottom: NO_BORDER,
      left: NO_BORDER,
      right: NO_BORDER,
      insideHorizontal: NO_BORDER,
      insideVertical: NO_BORDER
    },
    rows
  });
}

export function buildEndAnswerSection(questions, useFallback, helpers) {
  const entries = questions
    .map((question) => ({
      number: question.number,
      resolved: resolveQuestionAnswer(question, useFallback)
    }))
    .filter((entry) => entry.resolved);

  if (!entries.length) return [];

  const blocks = [helpers.createSectionHeading("参考答案", { pageBreakBefore: true })];
  let shortBucket = [];

  const flushShortBucket = () => {
    if (!shortBucket.length) return;
    blocks.push(buildCompactAnswerTable(shortBucket));
    shortBucket = [];
  };

  for (const entry of entries) {
    const isShort = entry.resolved.compact.length <= SHORT_ANSWER_MAX_LEN;
    if (isShort) {
      shortBucket.push(entry);
    } else {
      flushShortBucket();
      blocks.push(
        helpers.createQuestionTitleParagraph(entry.number, entry.resolved.compact, {
          afterSpacing: 90,
          titleRuns: entry.resolved.compact === entry.resolved.inline ? (entry.resolved.inlineRuns ?? null) : null
        })
      );
    }
  }
  flushShortBucket();

  return blocks;
}
