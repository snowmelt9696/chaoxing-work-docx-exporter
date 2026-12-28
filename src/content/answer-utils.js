import { extractRichRuns, extractVisibleText } from "./text-utils.js";

const RIGHT_ANSWER_SELECTORS = [
  ".mark_key .rightAnswerContent",
  ".rightAnswerContent",
  ".correctAnswer .answerCon",
  ".rightAnswer",
  ".right_answer",
  ".correct-answer",
  ".correctAnswer",
  ".reference-answer",
  ".referenceAnswer",
  ".answer-result"
];

const STU_ANSWER_SELECTORS = [
  ".mark_key .stuAnswerContent",
  ".stuAnswerContent",
  ".myAnswer .answerCon",
  ".myAnswer",
  ".my_answer",
  ".stuAnswer"
];

const ANSWER_PREFIX_PATTERN = /^(?:正确答案|参考答案|标准答案|我的答案|我的作答|答案)\s*[：:]\s*/;
const TRAILING_NOISE_PATTERN = /\s*(?:我的答案|我的作答|正确答案|参考答案|答案解析|AI讲解)\s*[：:]?.*$/;
const TRAILING_SCORE_PATTERN = /\s+\d+(?:\.\d+)?\s*分(?:\s*AI讲解)?\s*$/;

const CHOICE_ONLY_PATTERN = /^([A-J])(?:[\s,，、;；]*([A-J]))*$/i;
const CHOICE_WITH_DESC_PATTERN = /^([A-J](?:[\s,，、;；]*[A-J])*)\s*[：:]\s*([\s\S]+)$/i;
const FALLBACK_STANDARD_PATTERN =
  /(?:正确答案|参考答案|标准答案)\s*[：:]\s*([^\n]+?)(?=\s+(?:我的答案|我的作答|答案解析|AI讲解|\d+(?:\.\d+)?\s*分(?:\s*AI讲解|\s*$))|$)/;
const FALLBACK_STU_PATTERN =
  /(?:我的答案|我的作答)\s*[：:]\s*([^\n]+?)(?=\s+(?:正确答案|参考答案|标准答案|答案解析|AI讲解|\d+(?:\.\d+)?\s*分(?:\s*AI讲解|\s*$))|$)/;

const JUDGE_NORMALIZE_MAP = {
  对: "对", 正确: "对", "√": "对", "✔": "对", "✓": "对", 是: "对", T: "对", TRUE: "对", Y: "对", YES: "对",
  错: "错", 错误: "错", "×": "错", "✘": "错", "✗": "错", 否: "错", F: "错", FALSE: "错", N: "错", NO: "错"
};

function cleanRawAnswer(rawText) {
  if (!rawText) return "";
  return rawText
    .replace(ANSWER_PREFIX_PATTERN, "")
    .replace(TRAILING_NOISE_PATTERN, "")
    .replace(TRAILING_SCORE_PATTERN, "")
    .replace(/[;；]\s*$/, "")
    .trim();
}

const FILL_BLOCK_SELECTOR = ".mark_fill, .fill_answer, .fillAnswer";
const FILL_RIGHT_LABEL = /^(?:正确答案|参考答案|标准答案)/;
const FILL_STU_LABEL = /^(?:我的答案|我的作答)/;

function collectLeafMatches(card, selector) {
  const nodes = [...card.querySelectorAll(selector)];
  if (nodes.length <= 1) return nodes;
  return nodes.filter((node) => !nodes.some((other) => other !== node && node.contains(other)));
}

function joinAnswerSegments(segments) {
  const cleaned = segments.map((s) => s.trim()).filter(Boolean);
  if (cleaned.length <= 1) return cleaned[0] ?? "";
  const isNumberedOrLong = cleaned.some((s) => /^\s*[（(]?\d+[）).．、]/.test(s) || s.length > 16);
  return cleaned.join(isNumberedOrLong ? "\n" : "；");
}

function mergeAnswerRuns(nodeList, joiner) {
  const hasRich = nodeList.some((node) => extractRichRuns(node)?.length);
  if (!hasRich) return null;
  const merged = [];
  nodeList.forEach((node, idx) => {
    if (idx > 0) merged.push({ text: joiner });
    const runs = extractRichRuns(node);
    if (runs?.length) merged.push(...runs);
    else {
      const text = extractVisibleText(node);
      if (text) merged.push({ text });
    }
  });
  return merged.length ? merged : null;
}

function readFillBlockAnswer(card, labelPattern) {
  for (const block of card.querySelectorAll(FILL_BLOCK_SELECTOR)) {
    const rawBlockText = extractVisibleText(block);
    if (!labelPattern.test(rawBlockText)) continue;
    const ddNodes = [...block.querySelectorAll("dd, .answer_p")];
    if (ddNodes.length > 0) {
      const parts = ddNodes.map((dd) => extractVisibleText(dd)).filter(Boolean);
      const text = joinAnswerSegments(parts);
      if (!text) continue;
      const joiner = text.includes("\n") ? "\n" : "；";
      return { text, richRuns: mergeAnswerRuns(ddNodes, joiner) };
    }
    const stripped = rawBlockText.replace(ANSWER_PREFIX_PATTERN, "").trim();
    if (stripped) return { text: stripped, richRuns: null };
  }
  return { text: "", richRuns: null };
}

function readSelectorAnswer(card, selectors) {
  for (const selector of selectors) {
    const nodes = collectLeafMatches(card, selector);
    if (!nodes.length) continue;
    const nonEmptyNodes = [];
    const parts = [];
    for (const node of nodes) {
      const text = extractVisibleText(node);
      if (!text) continue;
      nonEmptyNodes.push(node);
      parts.push(text);
    }
    if (!parts.length) continue;
    const text = joinAnswerSegments(parts);
    const joiner = text.includes("\n") ? "\n" : "；";
    return { text, richRuns: mergeAnswerRuns(nonEmptyNodes, joiner) };
  }
  return { text: "", richRuns: null };
}

function extractCompactChoiceLetters(text) {
  const letters = text.toUpperCase().match(/[A-J]/g) ?? [];
  return [...new Set(letters)].join("");
}

function normalizeJudgeValue(value) {
  const upper = value.trim().toUpperCase();
  return JUDGE_NORMALIZE_MAP[upper] ?? JUDGE_NORMALIZE_MAP[value.trim()] ?? "";
}

function mapLettersToOptionItems(letters, optionItems) {
  if (!optionItems.length) return [];
  const optionMap = new Map(optionItems.map((item) => [item.label.toUpperCase(), item]));
  return [...letters]
    .map((letter) => ({ letter, item: optionMap.get(letter) ?? null }))
    .filter((entry) => entry.item?.text);
}

function buildInlineRunsFromOptions(letters, mapped) {
  if (letters.length === 1) {
    const first = mapped[0]?.item;
    if (!first?.textRuns?.length) return null;
    return [{ text: `${letters}：` }, ...first.textRuns];
  }
  const hasAnyRich = mapped.some((entry) => entry.item?.textRuns?.length);
  if (!hasAnyRich) return null;

  const runs = [{ text: `${letters}（` }];
  mapped.forEach((entry, idx) => {
    if (idx > 0) runs.push({ text: "；" });
    runs.push({ text: `${entry.letter}. ` });
    if (entry.item.textRuns?.length) runs.push(...entry.item.textRuns);
    else runs.push({ text: entry.item.text });
  });
  runs.push({ text: "）" });
  return runs;
}

export function formatAnswerPair(rawAnswer, optionItems = [], meta = "") {
  const questionType = typeof meta === "string" ? meta : (meta?.questionType ?? "");
  const rawRichRuns = typeof meta === "string" ? null : (meta?.rawRichRuns ?? null);
  const cleaned = cleanRawAnswer(rawAnswer);
  if (!cleaned) return { inline: "", compact: "" };

  const judgeValue = normalizeJudgeValue(cleaned);
  if (judgeValue && (questionType === "判断题" || !optionItems.length || optionItems.length === 2)) {
    return { inline: judgeValue, compact: judgeValue };
  }

  if (CHOICE_ONLY_PATTERN.test(cleaned)) {
    const letters = extractCompactChoiceLetters(cleaned);
    return buildChoiceAnswerPair(letters, "", optionItems, questionType);
  }

  const descMatch = cleaned.match(CHOICE_WITH_DESC_PATTERN);
  if (descMatch) {
    const letters = extractCompactChoiceLetters(descMatch[1]);
    return buildChoiceAnswerPair(letters, descMatch[2].trim(), optionItems, questionType);
  }

  const preserveRuns = rawRichRuns?.length && cleaned === rawAnswer.trim() ? rawRichRuns : null;
  return { inline: cleaned, compact: cleaned, ...(preserveRuns ? { inlineRuns: preserveRuns } : {}) };
}

function buildChoiceAnswerPair(letters, fallbackDesc, optionItems, questionType) {
  if (questionType === "判断题" && letters.length === 1) {
    const mapped = mapLettersToOptionItems(letters, optionItems);
    const judgeFromOption = mapped[0] ? normalizeJudgeValue(mapped[0].item.text) : "";
    if (judgeFromOption) {
      return { inline: judgeFromOption, compact: judgeFromOption, inlineRuns: null };
    }
  }

  const mapped = mapLettersToOptionItems(letters, optionItems);
  const inlineRuns = mapped.length > 0 ? buildInlineRunsFromOptions(letters, mapped) : null;
  if (letters.length === 1) {
    const desc = mapped[0]?.item.text || fallbackDesc;
    return {
      inline: desc ? `${letters}：${desc}` : letters,
      compact: letters,
      inlineRuns
    };
  }

  if (mapped.length > 0) {
    const joined = mapped.map((entry) => `${entry.letter}. ${entry.item.text}`).join("；");
    return {
      inline: `${letters}（${joined}）`,
      compact: letters,
      inlineRuns
    };
  }

  return {
    inline: fallbackDesc ? `${letters}：${fallbackDesc}` : letters,
    compact: letters,
    inlineRuns: null
  };
}

function fallbackAnswerFromCard(card, pattern) {
  const text = extractVisibleText(card);
  const match = text.match(pattern);
  return match ? cleanRawAnswer(match[1]) : "";
}

export function extractStandardAnswer(card, optionItems = [], questionType = "") {
  const fromNode = readSelectorAnswer(card, RIGHT_ANSWER_SELECTORS);
  if (fromNode.text) return formatAnswerPair(fromNode.text, optionItems, { questionType, rawRichRuns: fromNode.richRuns });
  const fromFill = readFillBlockAnswer(card, FILL_RIGHT_LABEL);
  if (fromFill.text) return formatAnswerPair(fromFill.text, optionItems, { questionType, rawRichRuns: fromFill.richRuns });
  const fallback = fallbackAnswerFromCard(card, FALLBACK_STANDARD_PATTERN);
  return formatAnswerPair(fallback, optionItems, questionType);
}

export function extractStudentAnswer(card, optionItems = [], questionType = "") {
  const fromNode = readSelectorAnswer(card, STU_ANSWER_SELECTORS);
  if (fromNode.text) return formatAnswerPair(fromNode.text, optionItems, { questionType, rawRichRuns: fromNode.richRuns });
  const fromFill = readFillBlockAnswer(card, FILL_STU_LABEL);
  if (fromFill.text) return formatAnswerPair(fromFill.text, optionItems, { questionType, rawRichRuns: fromFill.richRuns });
  const fallback = fallbackAnswerFromCard(card, FALLBACK_STU_PATTERN);
  return formatAnswerPair(fallback, optionItems, questionType);
}

export function isStudentAnswerCorrect(card, pageIsFullScore = false) {
  if (card.querySelector(".marking_cuo, .mark_wrong, .icon-wrong, .Py_answer .cuo, .fr.cuo")) return false;
  if (card.querySelector(".marking_dui, .mark_right, .icon-right, .Py_answer .dui, .fr.dui")) return true;
  if (pageIsFullScore) return true;
  return false;
}

export function isStudentAnswerWrong(card, stdCompact = "", stuCompact = "") {
  if (card.querySelector(".marking_cuo, .mark_wrong, .icon-wrong, .Py_answer .cuo, .fr.cuo")) return true;
  if (card.querySelector(".marking_dui, .mark_right, .icon-right, .Py_answer .dui, .fr.dui")) return false;
  if (stdCompact && stuCompact) {
    return stdCompact.trim().toUpperCase() !== stuCompact.trim().toUpperCase();
  }
  return false;
}
