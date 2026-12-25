import {
  extractStandardAnswer,
  extractStudentAnswer,
  isStudentAnswerCorrect,
  isStudentAnswerWrong
} from "./answer-utils.js";
import { OPTION_SELECTORS, getOptionItems } from "./option-utils.js";
import {
  QUESTION_TYPE_PATTERN,
  detectEncryptedFont,
  extractNodeImages,
  extractVisibleText,
  normalizeQuestionType,
  sanitizeFilename,
  stripQuestionPrefix
} from "./text-utils.js";

const EXCLUDED_CONTAINER_SELECTOR = [
  "#rightHeight",
  ".fanyaMarking_right",
  ".topicNumber",
  ".topicNumber_list",
  "nav",
  "aside"
].join(",");

const QUESTION_CARD_SELECTORS = [
  ".questionLi",
  "[data-question-id]",
  "[data-questionid]",
  ".question-li",
  ".question-item",
  ".questionItem",
  ".subject-item",
  ".TiMu"
];

const QUESTION_TITLE_SELECTORS = [
  ".mark_name .qtContent",
  ".mark_name",
  ".Cy_TItle",
  ".question-title",
  ".question_title",
  ".subject-title",
  ".subject_title",
  ".topic-title"
];

const NON_TITLE_NOISE_SELECTORS = [
  ...OPTION_SELECTORS,
  ".mark_letter",
  ".qtDetail",
  ".mark_answer",
  ".mark_key",
  ".mark_score",
  ".analysisDiv",
  ".analysis",
  ".aiAssistant",
  ".rightAnswer",
  ".right_answer",
  ".correct-answer",
  ".reference-answer",
  ".myAnswer"
];

const GENERIC_PAGE_TITLES = new Set(["作业详情", "查看详情", "考试详情", "学习通", "超星学习通"]);

function isExcludedCard(node) {
  if (node.matches("a, button, #fanyaMarking, .fanyaMarking")) return true;
  return Boolean(node.closest?.(EXCLUDED_CONTAINER_SELECTOR));
}

function isQuestionCard(node) {
  if (isExcludedCard(node)) return false;
  const text = extractVisibleText(node);
  if (!text || /^\d+$/.test(text)) return false;

  return Boolean(
    node.matches(".questionLi, [data-question-id], [data-questionid]") ||
      QUESTION_TYPE_PATTERN.test(text) ||
      /^\s*\d+\s*[.．、]/.test(text)
  );
}

function findQuestionCards(root) {
  const candidates = [...root.querySelectorAll(QUESTION_CARD_SELECTORS.join(","))].filter(
    isQuestionCard
  );

  return candidates.filter(
    (candidate) =>
      !candidates.some((other) => other !== candidate && candidate.contains(other))
  );
}

function getQuestionType(card) {
  const shallowText = extractVisibleText(card.querySelector(".mark_name .colorShallow"));
  const shallowMatch = shallowText.match(QUESTION_TYPE_PATTERN);
  if (shallowMatch) return normalizeQuestionType(shallowMatch[1]);

  const sectionText = extractVisibleText(
    card.closest?.(".mark_item")?.querySelector(":scope > h2.type_tit, :scope > .type_tit")
  );
  const sectionMatch = sectionText.match(QUESTION_TYPE_PATTERN);
  if (sectionMatch) return normalizeQuestionType(sectionMatch[1]);

  const titleNode = card.querySelector(QUESTION_TITLE_SELECTORS.join(","));
  const titleMatch = extractVisibleText(titleNode ?? card).match(QUESTION_TYPE_PATTERN);
  return normalizeQuestionType(titleMatch?.[1] ?? "");
}

function getQuestionTitleData(card, baseUrl) {
  for (const selector of QUESTION_TITLE_SELECTORS) {
    const node = card.querySelector(selector);
    if (!node) continue;
    const isExactContent = selector.includes(".qtContent");
    const raw = extractVisibleText(node);
    const title = isExactContent ? raw : stripQuestionPrefix(raw);
    const titleImages = extractNodeImages(node, baseUrl);
    if (title || titleImages.length > 0) {
      return { title, titleImages };
    }
  }

  const fallbackText = stripQuestionPrefix(extractVisibleText(card, NON_TITLE_NOISE_SELECTORS));
  return { title: fallbackText, titleImages: [] };
}

function extractPageScores(root) {
  const scoreText = extractVisibleText(root.querySelector(".detailsHead .resultNum"));
  const infoText = extractVisibleText(root.querySelector(".detailsHead .infoHead"));
  const pageScoreMatch = scoreText.match(/(\d+(?:\.\d+)?)\s*分/);
  const maxScoreMatch = infoText.match(/满分\s*[：:]\s*(\d+(?:\.\d+)?)/);

  const pageScore = pageScoreMatch ? Number(pageScoreMatch[1]) : null;
  const pageMaxScore = maxScoreMatch ? Number(maxScoreMatch[1]) : null;
  const isFullScore =
    pageScore !== null &&
    pageMaxScore !== null &&
    pageMaxScore > 0 &&
    pageScore >= pageMaxScore;

  return { pageScore, pageMaxScore, isFullScore };
}

function findMetadata(root) {
  const markTitle = extractVisibleText(
    root.querySelector(".detailsHead > h2.mark_title, h2.mark_title, .mark_title, .CeYan h2, .titTxt")
  );
  const courseTitle = extractVisibleText(root.querySelector(".course-title, .courseName"));
  const workTitle = extractVisibleText(
    root.querySelector(".work-name, .workName, .work-title, .workTitle, .task-title")
  );
  const rawPageTitle = (root.title ?? "").replace(/\s*[-_|].*$/, "").trim();
  const safePageTitle = GENERIC_PAGE_TITLES.has(rawPageTitle) ? "" : rawPageTitle;

  const documentTitle =
    markTitle ||
    (courseTitle && workTitle && courseTitle !== workTitle
      ? `${courseTitle}-${workTitle}`
      : workTitle || courseTitle || safePageTitle || "学习通作业");

  return {
    documentTitle,
    courseName: courseTitle || markTitle || safePageTitle || "学习通课程",
    workName: workTitle || markTitle || "当前作业",
    ...extractPageScores(root)
  };
}

function buildStats(questions, hasEncryptedFont) {
  const typeCounts = {};
  const distinctTypes = [];
  let withStandardAnswer = 0;
  let withCorrectMyAnswerFallback = 0;
  let wrongCount = 0;
  let imageCount = 0;

  for (const question of questions) {
    if (!typeCounts[question.type]) distinctTypes.push(question.type);
    typeCounts[question.type] = (typeCounts[question.type] ?? 0) + 1;

    if (question.answer) {
      withStandardAnswer += 1;
    } else if (question.isMyAnswerCorrect && question.myAnswer) {
      withCorrectMyAnswerFallback += 1;
    }
    if (question.isMyAnswerWrong) wrongCount += 1;

    imageCount += question.titleImages.length;
    for (const item of question.optionItems) {
      imageCount += item.images.length;
    }
  }

  return {
    total: questions.length,
    typeCounts,
    distinctTypes,
    withStandardAnswer,
    withCorrectMyAnswerFallback,
    wrongCount,
    imageCount,
    hasEncryptedFont
  };
}

export function extractWork(root = document, options = {}) {
  const metadata = findMetadata(root);
  const baseUrl = options.baseUrl || root.baseURI || root.location?.href || "";
  const cards = findQuestionCards(root);

  const rawQuestions = cards
    .map((card) => {
      const type = getQuestionType(card);
      const { title, titleImages } = getQuestionTitleData(card, baseUrl);
      const optionItems = getOptionItems(card, baseUrl);
      const stdAnswer = extractStandardAnswer(card, optionItems, type);
      const stuAnswer = extractStudentAnswer(card, optionItems, type);
      const correctFlag = isStudentAnswerCorrect(card, metadata.isFullScore);
      const wrongFlag = isStudentAnswerWrong(card, stdAnswer.compact, stuAnswer.compact);

      return {
        type,
        title,
        titleImages,
        options: optionItems.map((item) => item.fullText),
        optionItems,
        answer: stdAnswer.inline,
        answerCompact: stdAnswer.compact,
        myAnswer: stuAnswer.inline,
        myAnswerCompact: stuAnswer.compact,
        isMyAnswerCorrect: correctFlag,
        isMyAnswerWrong: wrongFlag
      };
    })
    .filter((question) => question.title || question.titleImages.length > 0);

  const questions = rawQuestions.map((question, index) => ({
    number: index + 1,
    ...question
  }));

  return {
    ...metadata,
    questions,
    stats: buildStats(questions, detectEncryptedFont(root))
  };
}

export function mergeExtractedWorks(frameWorks = []) {
  const validWorks = frameWorks.filter((work) => work?.questions?.length > 0);
  if (!validWorks.length) return null;
  if (validWorks.length === 1) return validWorks[0];

  const sorted = [...validWorks].sort((a, b) => b.questions.length - a.questions.length);
  return sorted[0];
}

export { sanitizeFilename };
