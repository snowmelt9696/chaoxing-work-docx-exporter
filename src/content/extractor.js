import {
  extractStandardAnswer,
  extractStudentAnswer,
  isStudentAnswerCorrect,
  isStudentAnswerWrong
} from "./answer-utils.js";
import {
  cloneCardWithDecodedSecrets,
  resolveDocumentSecretMap
} from "./cxsecret-decoder.js";
import { OPTION_SELECTORS, getOptionItems } from "./option-utils.js";
import { extractSharedOptionQuestions } from "./shared-option-utils.js";
import {
  QUESTION_TYPE_PATTERN,
  detectEncryptedFont,
  extractNodeImages,
  extractRichRuns,
  extractVisibleText,
  normalizeQuestionType,
  sanitizeFilename,
  stripLeadingCharsFromRuns,
  stripQuestionPrefix
} from "./text-utils.js";

const EXCLUDED_CONTAINER_SELECTOR =
  "#rightHeight,.fanyaMarking_right,.topicNumber,.topicNumber_list,nav,aside";
const QUESTION_CARD_SELECTORS = [
  ".questionLi", "[data-question-id]", "[data-questionid]",
  ".question-li", ".question-item", ".questionItem", ".subject-item", ".TiMu",
  ".sub_ques", ".subQuestion", ".reading_item", ".mark_read_item", ".sub_question_item"
];
const QUESTION_TITLE_SELECTORS = [
  ".mark_name .qtContent", ".mark_name", ".Zy_TItle .qtContent", ".Cy_TItle_p", ".Cy_TItle", ".Zy_TItle",
  ".question-title", ".question_title", ".subject-title", ".subject_title", ".topic-title"
];
const NON_TITLE_NOISE_SELECTORS = [
  ...OPTION_SELECTORS, ".mark_letter", ".qtDetail", ".B_stem", ".B-info", ".mark_answer", ".mark_key",
  ".mark_score", ".analysisDiv", ".analysis", ".aiAssistant", ".newAnswerBx",
  ".correctAnswerBx", ".myAnswerBx", ".answerKeyBx",
  ".rightAnswer", ".right_answer", ".correct-answer", ".reference-answer", ".myAnswer"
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

function extractSharedPassage(parent, childCards, baseUrl, secretMap) {
  const cloned = cloneCardWithDecodedSecrets(parent, secretMap);
  const safeClone = cloned === parent ? parent.cloneNode(true) : cloned;
  const childSet = new Set(childCards);
  const originalMatches = [...parent.querySelectorAll(QUESTION_CARD_SELECTORS.join(","))];
  const clonedMatches = [...safeClone.querySelectorAll(QUESTION_CARD_SELECTORS.join(","))];
  originalMatches.forEach((orig, idx) => {
    if (childSet.has(orig)) clonedMatches[idx]?.remove();
  });

  const text = stripQuestionPrefix(extractVisibleText(safeClone, NON_TITLE_NOISE_SELECTORS));
  const images = extractNodeImages(safeClone, baseUrl);
  const runs = extractRichRuns(safeClone, NON_TITLE_NOISE_SELECTORS);
  if (!text && !images.length) return null;

  return {
    id: parent.getAttribute("data-questionid") || parent.getAttribute("data") || text.slice(0, 40),
    text,
    ...(runs?.length ? { runs } : {}),
    images
  };
}

function findQuestionCardEntries(root, baseUrl, secretMap) {
  const candidates = [...root.querySelectorAll(QUESTION_CARD_SELECTORS.join(","))].filter(
    isQuestionCard
  );
  const leafCards = candidates.filter(
    (candidate) =>
      !candidates.some((other) => other !== candidate && candidate.contains(other))
  );

  const sharedByLeaf = new Map();
  for (const parent of candidates) {
    if (leafCards.includes(parent)) continue;
    const ownedLeaves = leafCards.filter((leaf) => parent.contains(leaf));
    if (!ownedLeaves.length) continue;
    const passage = extractSharedPassage(parent, ownedLeaves, baseUrl, secretMap);
    if (!passage) continue;
    for (const leaf of ownedLeaves) {
      if (!sharedByLeaf.has(leaf)) sharedByLeaf.set(leaf, passage);
    }
  }

  return leafCards.map((card) => ({ card, sharedContext: sharedByLeaf.get(card) ?? null }));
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
    const isExactContent = selector === ".mark_name .qtContent";
    const raw = extractVisibleText(node);
    const title = isExactContent ? raw : stripQuestionPrefix(raw);
    const rawRuns = extractRichRuns(node);
    const titleRuns = rawRuns
      ? isExactContent
        ? rawRuns
        : stripLeadingCharsFromRuns(rawRuns, Math.max(0, raw.length - title.length))
      : null;
    const titleImages = extractNodeImages(node, baseUrl);
    if (title || titleImages.length > 0) {
      return { title, titleRuns, titleImages };
    }
  }

  const fallbackText = stripQuestionPrefix(extractVisibleText(card, NON_TITLE_NOISE_SELECTORS));
  return { title: fallbackText, titleRuns: null, titleImages: [] };
}

function extractPageScores(root) {
  const scoreText = extractVisibleText(root.querySelector(".detailsHead .resultNum"));
  const infoText = extractVisibleText(root.querySelector(".detailsHead .infoHead"));
  const pageScoreMatch = scoreText.match(/(\d+(?:\.\d+)?)\s*分/);
  const maxScoreMatch = infoText.match(/满分\s*[：:]\s*(\d+(?:\.\d+)?)/);

  const pageScore = pageScoreMatch ? Number(pageScoreMatch[1]) : null;
  const pageMaxScore = maxScoreMatch ? Number(maxScoreMatch[1]) : null;
  const isFullScore = pageScore !== null && pageMaxScore !== null && pageMaxScore > 0 && pageScore >= pageMaxScore;
  return { pageScore, pageMaxScore, isFullScore };
}

const MARK_TITLE_SELECTORS = [
  ".detailsHead > h2.mark_title", "h2.mark_title", ".mark_title",
  ".ceyan_name h3", ".ceyan_name h2", ".CeYan h2", ".ceyan_name", ".titTxt"
];

function findMetadata(root) {
  let markTitle = "";
  for (const selector of MARK_TITLE_SELECTORS) {
    markTitle = extractVisibleText(root.querySelector(selector));
    if (markTitle) break;
  }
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

export function buildWorkStats(questions, hasEncryptedFont = false) {
  const typeCounts = {};
  const distinctTypes = [];
  const seenSharedImages = new Set();
  let withStandardAnswer = 0;
  let withCorrectMyAnswerFallback = 0;
  let wrongCount = 0;
  let imageCount = 0;

  for (const question of questions) {
    if (!typeCounts[question.type]) distinctTypes.push(question.type);
    typeCounts[question.type] = (typeCounts[question.type] ?? 0) + 1;

    if (question.answer) withStandardAnswer += 1;
    else if (question.isMyAnswerCorrect && question.myAnswer) withCorrectMyAnswerFallback += 1;
    if (question.isMyAnswerWrong) wrongCount += 1;

    imageCount += question.titleImages.length;
    for (const item of question.optionItems) imageCount += item.images.length;
    for (const img of question.sharedContext?.images ?? []) {
      if (!seenSharedImages.has(img.src)) {
        seenSharedImages.add(img.src);
        imageCount += 1;
      }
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
  const secretMap = resolveDocumentSecretMap(root);
  const entries = findQuestionCardEntries(root, baseUrl, secretMap);

  const rawQuestions = entries
    .flatMap(({ card, sharedContext }) => {
      const targetCard = cloneCardWithDecodedSecrets(card, secretMap);
      const type = getQuestionType(targetCard);
      const { title, titleRuns, titleImages } = getQuestionTitleData(targetCard, baseUrl);
      const optionItems = getOptionItems(targetCard, baseUrl);
      const b1Questions = extractSharedOptionQuestions({
        card: targetCard, type, title, titleImages, optionItems, baseUrl, pageIsFullScore: metadata.isFullScore
      });
      if (b1Questions?.length) return b1Questions;
      const stdAnswer = extractStandardAnswer(targetCard, optionItems, type);
      const stuAnswer = extractStudentAnswer(targetCard, optionItems, type);
      const correctFlag = isStudentAnswerCorrect(targetCard, metadata.isFullScore);
      const wrongFlag = isStudentAnswerWrong(targetCard, stdAnswer.compact, stuAnswer.compact);

      return [{
        type,
        title,
        ...(titleRuns?.length ? { titleRuns } : {}),
        titleImages,
        ...(sharedContext ? { sharedContext } : {}),
        options: optionItems.map((item) => item.fullText),
        optionItems,
        answer: stdAnswer.inline,
        ...(stdAnswer.inlineRuns?.length ? { answerRuns: stdAnswer.inlineRuns } : {}),
        answerCompact: stdAnswer.compact,
        myAnswer: stuAnswer.inline,
        ...(stuAnswer.inlineRuns?.length ? { myAnswerRuns: stuAnswer.inlineRuns } : {}),
        myAnswerCompact: stuAnswer.compact,
        isMyAnswerCorrect: correctFlag,
        isMyAnswerWrong: wrongFlag
      }];
    })
    .filter((question) => question.title || question.titleImages.length > 0);

  const questions = rawQuestions.map((question, index) => ({
    number: index + 1,
    ...question
  }));

  const hasUnresolvedEncryptedFont = secretMap.size === 0 && detectEncryptedFont(root);
  return {
    ...metadata,
    questions,
    stats: buildWorkStats(questions, hasUnresolvedEncryptedFont)
  };
}

export function mergeExtractedWorks(frameWorks = []) {
  const validWorks = frameWorks.filter((work) => work?.questions?.length > 0);
  if (!validWorks.length) return null;
  if (validWorks.length === 1) return validWorks[0];

  return [...validWorks].sort((a, b) => b.questions.length - a.questions.length)[0];
}

export { sanitizeFilename };
