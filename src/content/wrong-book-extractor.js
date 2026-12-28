import { formatAnswerPair } from "./answer-utils.js";
import { cloneCardWithDecodedSecrets } from "./cxsecret-decoder.js";
import { extractNodeTables } from "./media-table-utils.js";
import { parseOptionItem } from "./option-utils.js";
import {
  QUESTION_TYPE_PATTERN,
  extractNodeImages,
  extractRichRuns,
  extractVisibleText,
  normalizeQuestionType,
  stripLeadingCharsFromRuns,
  stripQuestionPrefix
} from "./text-utils.js";

const WRONG_BOOK_URL_PATTERN = /\/wrongque\/page\b/i;
const WRONG_BOOK_CARD_SELECTOR = ".wrong-topic-list";
const WRONG_BOOK_ROOT_SELECTOR = ".wronggather-page, .wrong-topic-lists, .wrong-topic-list";
const SHARED_OPTION_TYPE_PATTERN = /^(?:B1型题|共用选项题|配伍选择题|配伍题|B型题)$/;
const SHARED_CHOICE_LETTERS_PATTERN = /^[A-J]{2,}$/i;
const MY_ANSWER_LABEL_PATTERN = /^我的答案\s*[：:]/;
const RIGHT_ANSWER_LABEL_PATTERN = /^(?:正确答案|参考答案|标准答案)\s*[：:]/;
const SUB_STEM_EXCLUDE_SELECTORS = [
  ".topic-sub-title",
  ".topic-options",
  ".topic-answers-panduan",
  "ul.marginL30",
  ".topic-analysis",
  ".delete-con"
];

export function isWrongBookPage(root = document, pageUrl = "") {
  if (!root?.querySelector) return false;
  if (root.querySelector(WRONG_BOOK_ROOT_SELECTOR)) return true;
  return WRONG_BOOK_URL_PATTERN.test(pageUrl || root.location?.href || root.baseURI || "");
}

function readNodeContent(node, baseUrl, excludeSelectors = []) {
  if (!node) {
    return { text: "", runs: null, images: [], tables: [], textNoTables: "", runsNoTables: null };
  }
  const text = extractVisibleText(node, excludeSelectors);
  const runs = extractRichRuns(node, excludeSelectors);
  const images = extractNodeImages(node, baseUrl);
  const tables = extractNodeTables(node);
  const noTblExclude = [...excludeSelectors, "table"];
  const textNoTables = tables.length ? extractVisibleText(node, noTblExclude) : "";
  const runsNoTables = tables.length ? extractRichRuns(node, noTblExclude) : null;
  return { text, runs, images, tables, textNoTables, runsNoTables };
}

function extractWrongBookType(container, fallbackType = "") {
  const badgeText = extractVisibleText(container.querySelector(".topic-title .colorShallow, .topic-sub-title .colorShallow"));
  const badgeMatch = badgeText.match(QUESTION_TYPE_PATTERN);
  if (badgeMatch) return normalizeQuestionType(badgeMatch[1]);
  const titleText = extractVisibleText(container.querySelector(".topic-title, .topic-sub-title"));
  const titleMatch = titleText.match(QUESTION_TYPE_PATTERN);
  if (titleMatch) return normalizeQuestionType(titleMatch[1]);
  return fallbackType || "未识别题型";
}

function extractWrongBookOptions(container, baseUrl) {
  const items = [];
  const seen = new Set();
  for (const li of container.querySelectorAll("ul.topic-options > li.topic-option-list")) {
    const target = li.querySelector(".option-txt") ?? li;
    const images = extractNodeImages(target, baseUrl);
    const parsed = parseOptionItem(extractVisibleText(target), images, extractRichRuns(target));
    if (!parsed || seen.has(parsed.label)) continue;
    seen.add(parsed.label);
    items.push(parsed);
  }
  return items;
}

function extractInlineSharedOptions(container, baseUrl) {
  const items = [];
  const seen = new Set();
  let headerHint = "";
  for (const li of container.querySelectorAll("ul.marginL30 > li.topic-answer-lists")) {
    if (li.classList.contains("answer-my") || li.classList.contains("answer-default")) continue;
    const raw = extractVisibleText(li);
    if (MY_ANSWER_LABEL_PATTERN.test(raw) || RIGHT_ANSWER_LABEL_PATTERN.test(raw)) continue;
    for (const p of li.querySelectorAll("p")) {
      const pText = extractVisibleText(p);
      if (!pText) continue;
      const parsed = parseOptionItem(pText, extractNodeImages(p, baseUrl), extractRichRuns(p));
      if (parsed && !seen.has(parsed.label)) {
        seen.add(parsed.label);
        items.push(parsed);
      } else if (!headerHint && /共用/.test(pText)) {
        headerHint = pText.replace(/[：:]\s*$/, "").trim();
      }
    }
  }
  return { items, headerHint };
}

function formatSharedOptionSequence(rawValue, optionItems) {
  const letters = rawValue.trim().toUpperCase();
  if (!SHARED_CHOICE_LETTERS_PATTERN.test(letters)) return null;
  const optMap = new Map(optionItems.map((item) => [item.label.toUpperCase(), item.text]));
  const compactParts = [...letters].map((ch, i) => `(${i + 1}) ${ch}`);
  const inlineParts = [...letters].map((ch, i) => {
    const desc = optMap.get(ch);
    return desc ? `(${i + 1}) ${ch}：${desc}` : `(${i + 1}) ${ch}`;
  });
  return { inline: inlineParts.join("\n"), compact: compactParts.join("；") };
}

function extractWrongBookAnswers(container, optionItems, type) {
  let rawStd = "";
  let stdRuns = null;
  let rawStu = "";
  let stuRuns = null;

  for (const li of container.querySelectorAll("li.topic-answer-lists")) {
    const fullText = extractVisibleText(li);
    if (!fullText) continue;
    const isMy = li.classList.contains("answer-my") || MY_ANSWER_LABEL_PATTERN.test(fullText);
    const isRight = !isMy && (li.classList.contains("answer-default") || RIGHT_ANSWER_LABEL_PATTERN.test(fullText));
    if (!isMy && !isRight) continue;

    const valNode = li.querySelector(".option-txt");
    const valText = valNode
      ? extractVisibleText(valNode)
      : fullText.replace(isMy ? MY_ANSWER_LABEL_PATTERN : RIGHT_ANSWER_LABEL_PATTERN, "").trim();
    const valRuns = valNode ? extractRichRuns(valNode) : null;
    if (isMy && !rawStu) {
      rawStu = valText;
      stuRuns = valRuns;
    } else if (isRight && !rawStd) {
      rawStd = valText;
      stdRuns = valRuns;
    }
  }

  const isShared = SHARED_OPTION_TYPE_PATTERN.test(type);
  const std = (isShared && formatSharedOptionSequence(rawStd, optionItems)) ||
    formatAnswerPair(rawStd, optionItems, { questionType: type, rawRichRuns: stdRuns });
  const stu = (isShared && formatSharedOptionSequence(rawStu, optionItems)) ||
    formatAnswerPair(rawStu, optionItems, { questionType: type, rawRichRuns: stuRuns });
  return { std, stu };
}

function buildWrongBookQuestion({ type, content, optionItems, std, stu, sharedContext, isWrong, recordId }) {
  return {
    type,
    title: content.text,
    ...(content.runs?.length ? { titleRuns: content.runs } : {}),
    ...(content.tables?.length
      ? {
          titleTables: content.tables,
          titleNoTables: content.textNoTables,
          ...(content.runsNoTables?.length ? { titleNoTablesRuns: content.runsNoTables } : {})
        }
      : {}),
    titleImages: content.images,
    ...(sharedContext ? { sharedContext } : {}),
    options: optionItems.map((item) => item.fullText),
    optionItems,
    answer: std.inline,
    ...(std.inlineRuns?.length ? { answerRuns: std.inlineRuns } : {}),
    answerCompact: std.compact,
    myAnswer: stu.inline,
    ...(stu.inlineRuns?.length ? { myAnswerRuns: stu.inlineRuns } : {}),
    myAnswerCompact: stu.compact,
    isMyAnswerCorrect: !isWrong && Boolean(stu.compact && std.compact),
    isMyAnswerWrong: isWrong,
    ...(recordId ? { sourceRecordId: recordId } : {})
  };
}

function parseCompositeWrongCard(card, outerType, outerContent, recordId, baseUrl) {
  const sharedContext =
    outerContent.text || outerContent.images.length || outerContent.tables.length
      ? {
          id: recordId || outerContent.text.slice(0, 40),
          label: "【共用材料】",
          text: outerContent.text,
          ...(outerContent.textNoTables ? { textNoTables: outerContent.textNoTables } : {}),
          ...(outerContent.runs?.length ? { runs: outerContent.runs } : {}),
          ...(outerContent.tables?.length ? { tables: outerContent.tables } : {}),
          images: outerContent.images
        }
      : null;

  const subNodes = [...card.querySelectorAll(".topic-sub-list")];
  return subNodes
    .map((sub, idx) => {
      const subType = extractWrongBookType(sub, outerType === "阅读理解" ? "单选题" : outerType);
      const rawContent = readNodeContent(sub, baseUrl, SUB_STEM_EXCLUDE_SELECTORS);
      const stripped = stripQuestionPrefix(rawContent.text);
      const trimLen = Math.max(0, rawContent.text.length - stripped.length);
      const content = {
        ...rawContent,
        text: stripped,
        runs: rawContent.runs ? stripLeadingCharsFromRuns(rawContent.runs, trimLen) : null
      };
      const optionItems = extractWrongBookOptions(sub, baseUrl);
      const { std, stu } = extractWrongBookAnswers(sub, optionItems, subType);
      const isWrong =
        std.compact && stu.compact
          ? std.compact.trim().toUpperCase() !== stu.compact.trim().toUpperCase()
          : Boolean(sub.querySelector(".option-wrong"));
      return buildWrongBookQuestion({
        type: subType,
        content,
        optionItems,
        std,
        stu,
        sharedContext,
        isWrong,
        recordId: recordId ? `${recordId}#${idx + 1}` : ""
      });
    })
    .filter((q) => q.title || q.titleImages.length > 0 || q.optionItems.length > 0);
}

export function extractWrongBookQuestions(root = document, baseUrl = "", secretMap = new Map()) {
  const cards = [...root.querySelectorAll(WRONG_BOOK_CARD_SELECTOR)];
  const questions = [];

  for (const rawCard of cards) {
    const card = cloneCardWithDecodedSecrets(rawCard, secretMap);
    const recordId = card.querySelector("[recordid]")?.getAttribute("recordid") ?? "";
    const type = extractWrongBookType(card);
    const titleNode = card.querySelector(".topic-title .topic-txt") ?? card.querySelector(".topic-title");
    const excludeTitle = titleNode?.classList?.contains("topic-txt") ? [] : [".topic-number", ".colorShallow", ".delete-con"];
    const outerContent = readNodeContent(titleNode, baseUrl, excludeTitle);

    if (card.querySelector(".topic-sub-list")) {
      questions.push(...parseCompositeWrongCard(card, type, outerContent, recordId, baseUrl));
      continue;
    }

    let optionItems = extractWrongBookOptions(card, baseUrl);
    let content = outerContent;
    if (!optionItems.length) {
      const inlineShared = extractInlineSharedOptions(card, baseUrl);
      if (inlineShared.items.length) {
        optionItems = inlineShared.items;
        if (!content.text && inlineShared.headerHint) content = { ...content, text: inlineShared.headerHint };
      }
    }

    const { std, stu } = extractWrongBookAnswers(card, optionItems, type);
    const isWrong =
      std.compact && stu.compact
        ? std.compact.trim().toUpperCase() !== stu.compact.trim().toUpperCase()
        : true;
    const q = buildWrongBookQuestion({ type, content, optionItems, std, stu, sharedContext: null, isWrong, recordId });
    if (q.title || q.titleImages.length > 0 || q.optionItems.length > 0) questions.push(q);
  }

  return { questions, cardCount: cards.length };
}

function readHiddenValue(root, selector) {
  return String(root.querySelector?.(selector)?.value ?? root.querySelector?.(selector)?.getAttribute?.("value") ?? "").trim();
}

export function extractWrongBookMeta(root = document, pageUrl = "", loadedCardCount = 0) {
  const courseid = readHiddenValue(root, "#courseid");
  const clazzid = readHiddenValue(root, "#clazzid");
  const cpi = readHiddenValue(root, "#cpi");
  const stuId = readHiddenValue(root, "#stuId");
  const type = readHiddenValue(root, "#queType");
  const keyWord = readHiddenValue(root, "#searchQueKeyWord");
  const topicArr = readHiddenValue(root, "#topicArr") || readHiddenValue(root, "#microTopicId");
  const pageNum = Number.parseInt(readHiddenValue(root, "#pageNum"), 10) || 1;
  const totalPage = Number.parseInt(readHiddenValue(root, "#totalPage"), 10) || 1;
  const loadingText = extractVisibleText(root.querySelector?.("#loading"));
  const isAtBottom = /已经到底了|没有更多/.test(loadingText);
  const nextPage = pageNum <= 1 ? 2 : pageNum;

  let postUrl = "";
  try {
    postUrl = new URL("/mooc2-ans/wrongque/data", pageUrl || "https://mooc2-ans.chaoxing.com/").href;
  } catch {
    postUrl = "https://mooc2-ans.chaoxing.com/mooc2-ans/wrongque/data";
  }

  const hasMore = Boolean(courseid && clazzid && totalPage > 1 && !isAtBottom && nextPage <= totalPage);
  return {
    postUrl,
    params: { clazzid, courseid, cpi, type, keyWord, topicArr, stuId },
    nextPage,
    totalPage,
    loadedCards: loadedCardCount,
    hasMore
  };
}
