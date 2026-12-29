import { resolveChoicePayload } from "./cloze-format.js";
import { resolveQuestionAnswer } from "./docx-answers.js";
import { highlightQuestionRuns } from "./highlight-utils.js";

const BLANK_PATTERN = /（\s*[_\u00a0\u3000]*\s*）|\(\s*[_\u00a0\u3000]*\s*\)|_{2,}|＿{2,}/g;
const NEGATIVE_STEM_PATTERN =
  /(不正确的是|不正确的有|错误的是|错误的有|不属于|不包括|不用于|不宜用于|禁用于|禁忌证|不正确|无关|除外|错误|不对|不宜|不能|不会|不是|错误的叙述|错误的说法)/;
const CHOICE_LETTERS_PATTERN = /^[A-J]+$/i;
const TRAILING_PUNCT_CONNECT = /[：:是为有的即称作指叫]$/;

function toBaseRuns(text, runs) {
  if (runs?.length) return runs.map((r) => ({ ...r, text: String(r.text ?? "") }));
  return text ? [{ text: String(text) }] : [];
}

function sliceRunsByRange(runs, start, end) {
  if (end <= start) return [];
  const result = [];
  let offset = 0;
  for (const seg of runs) {
    const raw = String(seg.text ?? "");
    const segStart = offset;
    const segEnd = offset + raw.length;
    offset = segEnd;
    if (segEnd <= start || segStart >= end) continue;
    const from = Math.max(0, start - segStart);
    const to = Math.min(raw.length, end - segStart);
    const piece = raw.slice(from, to);
    if (piece) result.push({ ...seg, text: piece });
  }
  return result;
}

function findBlanks(text) {
  const matches = [];
  BLANK_PATTERN.lastIndex = 0;
  let m = BLANK_PATTERN.exec(text);
  while (m) {
    matches.push({ start: m.index, end: m.index + m[0].length });
    m = BLANK_PATTERN.exec(text);
  }
  return matches;
}

function buildTextSegment(text, runs, highlightKeywords) {
  if (!text) return null;
  const finalRuns = highlightKeywords ? highlightQuestionRuns(text, runs) : runs;
  return { kind: "text", text, ...(finalRuns?.length ? { runs: finalRuns } : {}) };
}

function spliceBlanksIntoSegments({ baseRuns, fullText, blanks, clozes, highlightKeywords }) {
  const segments = [];
  let cursor = 0;

  blanks.forEach((slot, idx) => {
    const beforeText = fullText.slice(cursor, slot.start);
    const beforeSeg = buildTextSegment(beforeText, sliceRunsByRange(baseRuns, cursor, slot.start), highlightKeywords);
    if (beforeSeg) segments.push(beforeSeg);
    segments.push({ kind: "cloze", blankIndex: idx + 1, ...clozes[idx] });
    cursor = slot.end;
  });

  const tailText = fullText.slice(cursor);
  const tailSeg = buildTextSegment(tailText, sliceRunsByRange(baseRuns, cursor, fullText.length), highlightKeywords);
  if (tailSeg) segments.push(tailSeg);
  return segments;
}

function splitFillParts(answerText, blankCount) {
  const raw = String(answerText ?? "").trim();
  if (!raw) return [];
  const stripNum = (s) => s.replace(/^\s*(?:[（(]\d+[)）]|\d+[.．、）)]|[①-⑩])\s*/, "").trim();

  if (raw.includes("\n")) {
    const lines = raw.split(/\r?\n/).map(stripNum).filter(Boolean);
    if (lines.length > 1) return lines;
  }
  if (blankCount > 1) {
    const bySemi = raw.split(/[；;]/).map(stripNum).filter(Boolean);
    if (bySemi.length === blankCount) return bySemi;
    const byNum = raw.split(/(?=(?:[（(]\d+[)）]|\d+[.．、]))/).map(stripNum).filter(Boolean);
    if (byNum.length === blankCount) return byNum;
  }
  return [stripNum(raw)];
}

function appendClozeToStem(title, titleRuns, clozeItem, highlightKeywords) {
  const baseRuns = toBaseRuns(title, titleRuns);
  const fullText = baseRuns.map((r) => r.text).join("").trimEnd();
  const stemSeg = buildTextSegment(fullText, sliceRunsByRange(baseRuns, 0, fullText.length), highlightKeywords);
  const segments = stemSeg ? [stemSeg] : [];
  const needsColon = !clozeItem.block && fullText && !TRAILING_PUNCT_CONNECT.test(fullText) && !/[？?]$/.test(fullText);
  if (needsColon) segments.push({ kind: "text", text: "：" });
  else if (!clozeItem.block && /[？?]$/.test(fullText)) segments.push({ kind: "text", text: " → " });
  segments.push({ kind: "cloze", blankIndex: 1, ...clozeItem });
  return segments;
}

function convertChoiceQuestion(question, resolved, highlightKeywords) {
  const compact = String(resolved.compact ?? "").trim();
  const choiceOptions = question.optionItems?.length
    ? question.optionItems
    : (question.sharedOptionItems ?? []);
  const payload = CHOICE_LETTERS_PATTERN.test(compact)
    ? resolveChoicePayload(compact, choiceOptions)
    : null;
  const clozeData = payload ?? {
    text: resolved.inline.replace(/^[A-J]+[：:]\s*/, "").trim() || resolved.inline,
    runs: null,
    note: "",
    keepOptions: Boolean(question.optionItems?.length)
  };
  const baseRuns = toBaseRuns(question.title, question.titleRuns);
  const fullText = baseRuns.map((r) => r.text).join("");
  const blanks = findBlanks(fullText);
  const segments = blanks.length
    ? spliceBlanksIntoSegments({
        baseRuns,
        fullText,
        blanks: [blanks[blanks.length - 1]],
        clozes: [{ text: clozeData.text, runs: clozeData.runs }],
        highlightKeywords
      })
    : appendClozeToStem(question.title, question.titleRuns, { text: clozeData.text, runs: clozeData.runs }, highlightKeywords);

  return {
    segments,
    answerText: clozeData.text,
    answerCompact: clozeData.text,
    note: clozeData.note || "",
    keepOptions: Boolean(clozeData.keepOptions),
    isNegative: Boolean(clozeData.isNegative) || NEGATIVE_STEM_PATTERN.test(question.title ?? "")
  };
}

function convertJudgeQuestion(question, resolved, highlightKeywords) {
  const isTrue = resolved.compact === "对" || resolved.inline === "对";
  const rawTitle = String(question.title ?? "");
  const hasBlank = findBlanks(rawTitle).length > 0;
  const cleanedTitle = hasBlank ? rawTitle.replace(BLANK_PATTERN, "").trim() : rawTitle.trim();
  const stemSeg = buildTextSegment(cleanedTitle, hasBlank ? null : question.titleRuns, highlightKeywords);
  const label = isTrue ? "✓ 正确" : "✗ 错误";
  const segments = [
    ...(stemSeg ? [stemSeg] : []),
    { kind: "text", text: "　" },
    { kind: "cloze", blankIndex: 1, text: label, isJudge: true, judgeCorrect: isTrue }
  ];
  return {
    segments,
    answerText: isTrue ? "对" : "错",
    answerCompact: isTrue ? "对" : "错",
    note: "",
    isNegative: !isTrue
  };
}

function convertFillOrSubjective(question, resolved, highlightKeywords) {
  const baseRuns = toBaseRuns(question.title, question.titleRuns);
  const fullText = baseRuns.map((r) => r.text).join("");
  const blanks = findBlanks(fullText);
  const isFill = question.type === "填空题" || blanks.length > 0;
  if (blanks.length > 0) {
    const parts = splitFillParts(resolved.inline, blanks.length);
    if (parts.length === blanks.length) {
      const segments = spliceBlanksIntoSegments({
        baseRuns,
        fullText,
        blanks,
        clozes: parts.map((p) => ({ text: p, runs: blanks.length === 1 ? resolved.inlineRuns : null })),
        highlightKeywords
      });
      return {
        segments,
        answerText: parts.join("；"),
        answerCompact: parts.join("；"),
        note: "",
        isNegative: NEGATIVE_STEM_PATTERN.test(question.title ?? "")
      };
    }
  }

  const isSubjective = !isFill && !(question.optionItems?.length);
  const clozeItem = { text: resolved.inline, runs: resolved.inlineRuns ?? null, block: isSubjective };
  const segments = appendClozeToStem(question.title, question.titleRuns, clozeItem, highlightKeywords);
  return {
    segments,
    answerText: resolved.inline,
    answerCompact: resolved.compact || resolved.inline,
    note: "",
    isNegative: NEGATIVE_STEM_PATTERN.test(question.title ?? "")
  };
}

export function convertQuestionToCloze(question, options = {}) {
  const { useCorrectMyAnswerFallback = false, highlightKeywords = false } = options;
  const resolved = resolveQuestionAnswer(question, useCorrectMyAnswerFallback);
  const hasTables = Boolean(question.titleTables?.length);
  const effectiveQuestion = hasTables
    ? { ...question, title: question.titleNoTables ?? "", titleRuns: question.titleNoTablesRuns ?? null }
    : question;
  const base = {
    number: question.number,
    type: question.type || "题目",
    isWrong: Boolean(question.isMyAnswerWrong),
    sharedContext: question.sharedContext ?? null,
    titleImages: question.titleImages ?? [],
    ...(hasTables ? { titleTables: question.titleTables } : {})
  };

  if (!resolved) {
    const stemSeg = buildTextSegment(effectiveQuestion.title, effectiveQuestion.titleRuns, highlightKeywords);
    return {
      ...base,
      hasAnswer: false,
      isFallback: false,
      isNegative: NEGATIVE_STEM_PATTERN.test(effectiveQuestion.title ?? ""),
      segments: [...(stemSeg ? [stemSeg] : []), { kind: "text", text: "（暂无答案）" }],
      answerText: "",
      answerCompact: "",
      note: "",
      keepOptions: Boolean(question.optionItems?.length),
      optionItems: question.optionItems ?? []
    };
  }

  const choiceOptions = effectiveQuestion.optionItems?.length
    ? effectiveQuestion.optionItems
    : (effectiveQuestion.sharedOptionItems ?? []);
  let converted;
  if (effectiveQuestion.type === "判断题" || (resolved.compact === "对" || resolved.compact === "错") && !(choiceOptions.length > 2)) {
    converted = convertJudgeQuestion(effectiveQuestion, resolved, highlightKeywords);
  } else if (choiceOptions.length) {
    converted = convertChoiceQuestion(effectiveQuestion, resolved, highlightKeywords);
  } else {
    converted = convertFillOrSubjective(effectiveQuestion, resolved, highlightKeywords);
  }

  return {
    ...base,
    ...converted,
    hasAnswer: true,
    isFallback: Boolean(resolved.isFallback),
    keepOptions: Boolean(converted.keepOptions),
    optionItems: converted.keepOptions ? (question.optionItems ?? []) : []
  };
}

export {
  computeBlankUnderscores,
  formatClozeAnkiText,
  formatClozeMarkdownLine,
  formatClozePlainLine
} from "./cloze-format.js";
