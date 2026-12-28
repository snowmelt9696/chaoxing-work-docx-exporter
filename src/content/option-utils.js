import {
  extractNodeImages,
  extractRichRuns,
  extractVisibleText,
  stripLeadingCharsFromRuns
} from "./text-utils.js";

export const OPTION_SELECTORS = [
  "ul.mark_letter > li",
  ".mark_letter > li",
  ".qtDetail > li",
  ".stem_answer .answerBg",
  ".answer_list > li",
  ".Zy_ul > li",
  ".Zy_ulTop > li",
  ".Zy_ulBottom > li",
  ".question-options > li",
  ".option-item",
  ".answer-option",
  ".answerOption",
  ".option"
];

const OPTION_PREFIX_PATTERN = /^([（(]?\s*([A-J])\s*(?:[.．、)）]|\s+)\s*)([\s\S]*)$/i;
const OPTION_BARE_LABEL_PATTERN = /^[（(]?\s*([A-J])\s*[.．、)）]?$/i;
const OPTION_TRAILING_RESULT_PATTERN =
  /\s*(?:我的答案|我的作答|正确答案|参考答案|标准答案|答案解析|AI讲解)\s*[：:].*$/;
const OPTION_TRAILING_MY_CHOICE_PATTERN = /\s+我的\s*[A-J]\s*[：:].*$/i;
const FALLBACK_OPTION_PATTERN =
  /(?:^|\s)([A-J])[.．、]\s*(.+?)(?=\s+[A-J][.．、]\s*|\s*我的(?:答案|作答)?\s*[A-J]?\s*[：:]|\s*(?:正确答案|参考答案|标准答案)\s*[：:]|\s+\d+(?:\.\d+)?\s*分(?:\s*AI讲解|\s*$)|$)/g;

const FALLBACK_EXCLUDE_SELECTORS = [
  ".mark_name",
  ".Cy_TItle",
  ".question-title",
  ".mark_answer",
  ".mark_score",
  ".analysisDiv",
  ".aiAssistant"
];

function cleanOptionBody(text) {
  return text
    .replace(OPTION_TRAILING_RESULT_PATTERN, "")
    .replace(OPTION_TRAILING_MY_CHOICE_PATTERN, "")
    .trim();
}

export function parseOptionItem(rawText, images = [], rawRuns = null) {
  const cleaned = cleanOptionBody(rawText);
  if (!cleaned) return null;

  const prefixed = cleaned.match(OPTION_PREFIX_PATTERN);
  if (prefixed) {
    const prefixLen = prefixed[1].length;
    const label = prefixed[2].toUpperCase();
    const text = prefixed[3].trim();
    if (!text && !images.length) return null;
    const textRuns = rawRuns ? stripLeadingCharsFromRuns(rawRuns, prefixLen) : null;
    return {
      label,
      text,
      fullText: text ? `${label}. ${text}` : `${label}.`,
      ...(textRuns?.length ? { textRuns } : {}),
      images
    };
  }

  const bare = cleaned.match(OPTION_BARE_LABEL_PATTERN);
  if (bare && images.length > 0) {
    const label = bare[1].toUpperCase();
    return { label, text: "", fullText: `${label}.`, images };
  }

  return null;
}

function extractStructuredOptionNode(node, images) {
  const labelNode = node.querySelector(":scope > .num_option, :scope > span.num_option, :scope > span:first-child");
  const bodyNode = node.querySelector(":scope > .answer_p, .answer_p");
  if (!labelNode || !bodyNode || labelNode === bodyNode) return null;
  const labelMatch = extractVisibleText(labelNode).match(OPTION_BARE_LABEL_PATTERN);
  if (!labelMatch) return null;
  const label = labelMatch[1].toUpperCase();
  const text = cleanOptionBody(extractVisibleText(bodyNode));
  if (!text && !images.length) return null;
  const textRuns = extractRichRuns(bodyNode);
  return {
    label,
    text,
    fullText: text ? `${label}. ${text}` : `${label}.`,
    ...(textRuns?.length ? { textRuns } : {}),
    images
  };
}

function extractOptionsFromDom(card, baseUrl) {
  for (const selector of OPTION_SELECTORS) {
    const nodes = [...card.querySelectorAll(selector)];
    if (!nodes.length) continue;

    const items = [];
    const seen = new Set();
    for (const node of nodes) {
      if (node.querySelector(selector)) continue;
      const images = extractNodeImages(node, baseUrl);
      const structured = extractStructuredOptionNode(node, images);
      const parsed =
        structured ?? parseOptionItem(extractVisibleText(node), images, extractRichRuns(node));
      if (!parsed || seen.has(parsed.label)) continue;
      seen.add(parsed.label);
      items.push(parsed);
    }
    if (items.length > 0) return items;
  }
  return [];
}

function extractOptionsFromFallbackText(card) {
  const optionAreaText = extractVisibleText(card, FALLBACK_EXCLUDE_SELECTORS);
  const items = [];
  const seen = new Set();

  for (const match of optionAreaText.matchAll(FALLBACK_OPTION_PATTERN)) {
    const label = match[1].toUpperCase();
    const text = cleanOptionBody(match[2]);
    if (!text || seen.has(label)) continue;
    seen.add(label);
    items.push({ label, text, fullText: `${label}. ${text}`, images: [] });
  }
  return items;
}

export function getOptionItems(card, baseUrl) {
  const fromDom = extractOptionsFromDom(card, baseUrl);
  return fromDom.length > 0 ? fromDom : extractOptionsFromFallbackText(card);
}
