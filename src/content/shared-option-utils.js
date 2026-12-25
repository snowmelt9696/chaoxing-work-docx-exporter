import { formatAnswerPair } from "./answer-utils.js";
import {
  extractNodeImages,
  extractRichRuns,
  extractVisibleText,
  stripLeadingCharsFromRuns,
  stripQuestionPrefix
} from "./text-utils.js";

const SUB_STEM_CONTAINER_SELECTOR = ".B_stem, .b_stem, .shared_stem, .sub_question, .subQuestions";
const RIGHT_ANSWER_SELECTORS = [
  ".mark_key .rightAnswerContent",
  ".rightAnswerContent",
  ".correctAnswer .answerCon",
  ".rightAnswer",
  ".correctAnswer"
];
const STU_ANSWER_SELECTORS = [
  ".mark_key .stuAnswerContent",
  ".stuAnswerContent",
  ".myAnswer .answerCon",
  ".myAnswer",
  ".stuAnswer"
];
const SUB_INDEX_PREFIX_PATTERN = /^\s*[（(]\s*(\d+)\s*[）)]\s*/;
const SUB_NUM_DOT_PREFIX_PATTERN = /^\s*(\d+)\s*[.．、)）]\s*/;
const INDEXED_ANS_GLOBAL_PATTERN = /[（(]\s*(\d+)\s*[）)]\s*([^（(\n]+?)(?=\s*[（(]\s*\d+\s*[）)]|\s*$)/g;
const GENERIC_B1_TITLE_PATTERN =
  /^(?:【[^】]*】|[（(][^）)]*[）)]|\s|B1型题|B型题|共用选项题|配伍选择题|配伍题|小题|题?共用备选答案|共用以下选项|共用选项|以下选项|[:：—\-~～\d])+$/i;

function parseSubStemNode(node, fallbackIndex, baseUrl) {
  const raw = extractVisibleText(node);
  const images = extractNodeImages(node, baseUrl);
  if (!raw && !images.length) return null;

  let index = fallbackIndex;
  let rest = raw;
  const parenMatch = raw.match(SUB_INDEX_PREFIX_PATTERN);
  if (parenMatch) {
    index = Number.parseInt(parenMatch[1], 10) || fallbackIndex;
    rest = raw.slice(parenMatch[0].length);
  } else {
    const dotMatch = raw.match(SUB_NUM_DOT_PREFIX_PATTERN);
    if (dotMatch) {
      index = Number.parseInt(dotMatch[1], 10) || fallbackIndex;
      rest = raw.slice(dotMatch[0].length);
    }
  }

  const title = stripQuestionPrefix(rest).trim() || rest.trim();
  const rawRuns = extractRichRuns(node);
  const strippedChars = Math.max(0, raw.length - title.length);
  const titleRuns = rawRuns ? stripLeadingCharsFromRuns(rawRuns, strippedChars) : null;
  return { index, title, titleRuns, images };
}

function collectSubStems(card, baseUrl) {
  const container = card.querySelector(SUB_STEM_CONTAINER_SELECTOR);
  if (!container) return [];
  let nodes = [...container.querySelectorAll(":scope > li")];
  if (!nodes.length) nodes = [...container.querySelectorAll("li")];
  if (!nodes.length) nodes = [...container.querySelectorAll(":scope > p, :scope > div")];

  const items = [];
  nodes.forEach((node, idx) => {
    const parsed = parseSubStemNode(node, idx + 1, baseUrl);
    if (parsed) items.push(parsed);
  });
  return items;
}

function parseIndexedAnswersFromText(text, outMap) {
  INDEXED_ANS_GLOBAL_PATTERN.lastIndex = 0;
  let match = INDEXED_ANS_GLOBAL_PATTERN.exec(text);
  while (match) {
    const idx = Number.parseInt(match[1], 10);
    const val = match[2].replace(/^(?:正确答案|参考答案|我的答案)\s*[：:]\s*/, "").trim();
    if (Number.isFinite(idx) && val && !outMap.has(idx)) {
      outMap.set(idx, val);
    }
    match = INDEXED_ANS_GLOBAL_PATTERN.exec(text);
  }
}

function extractIndexedAnswerMap(card, selectors) {
  const map = new Map();
  for (const selector of selectors) {
    const nodes = [...card.querySelectorAll(selector)];
    if (!nodes.length) continue;

    for (const node of nodes) {
      const spans = [...node.querySelectorAll("span")];
      if (spans.length > 0) {
        for (const span of spans) {
          parseIndexedAnswersFromText(extractVisibleText(span), map);
        }
      }
      parseIndexedAnswersFromText(extractVisibleText(node), map);
    }
    if (map.size > 0) return map;
  }
  return map;
}

function buildSharedOptionsContext({ card, title, titleImages, optionItems }) {
  const cleanIntro = title && !GENERIC_B1_TITLE_PATTERN.test(title.trim()) ? title.trim() : "";
  const lines = [];
  if (cleanIntro) lines.push(cleanIntro);
  for (const opt of optionItems) lines.push(opt.fullText);

  const hasRichOption = optionItems.some((opt) => opt.textRuns?.length);
  let runs = null;
  if (hasRichOption) {
    runs = [];
    if (cleanIntro) runs.push({ text: `${cleanIntro}\n` });
    optionItems.forEach((opt, idx) => {
      if (idx > 0) runs.push({ text: "\n" });
      runs.push({ text: opt.text ? `${opt.label}. ` : `${opt.label}.` });
      if (opt.textRuns?.length) runs.push(...opt.textRuns);
      else if (opt.text) runs.push({ text: opt.text });
    });
  }

  const images = [...(titleImages ?? [])];
  const seenImg = new Set(images.map((i) => i.src));
  for (const opt of optionItems) {
    for (const img of opt.images ?? []) {
      if (!seenImg.has(img.src)) {
        seenImg.add(img.src);
        images.push(img);
      }
    }
  }

  const rawText = lines.join("\n");
  const id =
    card.getAttribute("data-questionid") ||
    card.getAttribute("data") ||
    card.getAttribute("id") ||
    `b1-${rawText.slice(0, 48)}`;

  return {
    id,
    label: "【共用备选答案】",
    text: rawText,
    ...(runs?.length ? { runs } : {}),
    images
  };
}

function evaluateSubCorrectness(card, stdCompact, stuCompact, pageIsFullScore) {
  if (stdCompact && stuCompact) {
    const same = stdCompact.trim().toUpperCase() === stuCompact.trim().toUpperCase();
    return { isMyAnswerCorrect: same, isMyAnswerWrong: !same };
  }
  if (pageIsFullScore && stuCompact) {
    return { isMyAnswerCorrect: true, isMyAnswerWrong: false };
  }
  if (card.querySelector(".marking_cuo, .mark_wrong, .icon-wrong")) {
    return { isMyAnswerCorrect: false, isMyAnswerWrong: true };
  }
  if (card.querySelector(".marking_dui, .mark_right, .icon-right")) {
    return { isMyAnswerCorrect: true, isMyAnswerWrong: false };
  }
  return { isMyAnswerCorrect: false, isMyAnswerWrong: false };
}

export function extractSharedOptionQuestions({
  card,
  type,
  title,
  titleImages,
  optionItems,
  baseUrl,
  pageIsFullScore = false
}) {
  const subStems = collectSubStems(card, baseUrl);
  if (!subStems.length) return null;

  const stdMap = extractIndexedAnswerMap(card, RIGHT_ANSWER_SELECTORS);
  const stuMap = extractIndexedAnswerMap(card, STU_ANSWER_SELECTORS);
  const sharedContext =
    optionItems.length > 0 || titleImages.length > 0
      ? buildSharedOptionsContext({ card, title, titleImages, optionItems })
      : null;
  const resolvedType = type && type !== "未识别题型" ? type : "共用选项题";

  return subStems.map((sub) => {
    const rawStd = stdMap.get(sub.index) ?? "";
    const rawStu = stuMap.get(sub.index) ?? "";
    const stdAnswer = formatAnswerPair(rawStd, optionItems, "单选题");
    const stuAnswer = formatAnswerPair(rawStu, optionItems, "单选题");
    const { isMyAnswerCorrect, isMyAnswerWrong } = evaluateSubCorrectness(
      card,
      stdAnswer.compact,
      stuAnswer.compact,
      pageIsFullScore
    );

    return {
      type: resolvedType,
      title: sub.title,
      ...(sub.titleRuns?.length ? { titleRuns: sub.titleRuns } : {}),
      titleImages: sub.images,
      ...(sharedContext ? { sharedContext } : {}),
      options: [],
      optionItems: [],
      ...(optionItems.length ? { sharedOptionItems: optionItems } : {}),
      answer: stdAnswer.inline,
      ...(stdAnswer.inlineRuns?.length ? { answerRuns: stdAnswer.inlineRuns } : {}),
      answerCompact: stdAnswer.compact,
      myAnswer: stuAnswer.inline,
      ...(stuAnswer.inlineRuns?.length ? { myAnswerRuns: stuAnswer.inlineRuns } : {}),
      myAnswerCompact: stuAnswer.compact,
      isMyAnswerCorrect,
      isMyAnswerWrong
    };
  });
}
