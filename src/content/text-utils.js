const QUESTION_TYPE_NAMES = [
  "单选题",
  "多选题",
  "判断题",
  "填空题",
  "简答题",
  "论述题",
  "名词解释",
  "完形填空",
  "材料题",
  "阅读理解",
  "计算题",
  "案例分析",
  "综合题",
  "选词填空",
  "配对题",
  "排序题",
  "单选",
  "多选",
  "判断",
  "填空"
];

const TYPE_GROUP_PATTERN = QUESTION_TYPE_NAMES.join("|");
const TYPE_NORMALIZE_MAP = {
  单选: "单选题",
  多选: "多选题",
  判断: "判断题",
  填空: "填空题"
};

export const QUESTION_TYPE_PATTERN = new RegExp(`(${TYPE_GROUP_PATTERN})`);

const TYPE_PREFIX_PATTERN = new RegExp(
  `^(?:【\\s*(?:${TYPE_GROUP_PATTERN})(?:\\s*[,，]\\s*[^】]*)?\\s*】|[（(]\\s*(?:${TYPE_GROUP_PATTERN})(?:\\s*[,，]\\s*[^）)]*)?\\s*[）)])\\s*`
);
const SCORE_ONLY_PREFIX_PATTERN = /^[（(【]\s*\d+(?:\.\d+)?\s*分\s*[）)】]\s*/;
const HIDDEN_SELECTORS = [
  "script",
  "style",
  "noscript",
  "template",
  ".element-invisible-hidden",
  "[hidden]",
  '[aria-hidden="true"]'
].join(",");

const BLANK_PAREN_TOKEN = "__CX_BLANK_PAREN__";
const WINDOWS_RESERVED_NAME = /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;
const MAX_FILENAME_LENGTH = 80;
const MIN_CONTENT_IMAGE_PX = 16;
const PUA_CHAR_PATTERN = /[\uE000-\uF8FF]/;

export function normalizeQuestionType(rawType) {
  if (!rawType) return "未识别题型";
  return TYPE_NORMALIZE_MAP[rawType] ?? rawType;
}

function isHiddenInlineStyle(element) {
  const style = (element.getAttribute?.("style") ?? "").toLowerCase();
  return /display\s*:\s*none|visibility\s*:\s*hidden/.test(style);
}

function pruneInvisibleNodes(root) {
  root.querySelectorAll(HIDDEN_SELECTORS).forEach((el) => el.remove());
  root.querySelectorAll("[style]").forEach((el) => {
    if (isHiddenInlineStyle(el)) el.remove();
  });
}

function replaceSpecialElements(root, doc) {
  root.querySelectorAll("br").forEach((br) => {
    br.replaceWith(doc.createTextNode("\n"));
  });
  root.querySelectorAll("input[type='text'], input:not([type])").forEach((input) => {
    input.replaceWith(doc.createTextNode(" ______ "));
  });
}

export function collapseWhitespacePreservingBreaks(rawText) {
  const withPlaceholders = rawText
    .replace(/\u00a0/g, " ")
    .replace(/（\s{2,}）/g, `（${BLANK_PAREN_TOKEN}）`)
    .replace(/\(\s{2,}\)/g, `(${BLANK_PAREN_TOKEN})`);

  const lines = withPlaceholders
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t\f\v]+/g, " ").trim())
    .filter(Boolean);

  return lines
    .join("\n")
    .replaceAll(BLANK_PAREN_TOKEN, "    ")
    .trim();
}

export function extractVisibleText(node, removeSelectors = []) {
  if (!node) return "";
  const cloned = node.cloneNode(true);
  const doc = node.ownerDocument ?? document;

  pruneInvisibleNodes(cloned);
  if (removeSelectors.length > 0) {
    cloned.querySelectorAll(removeSelectors.join(",")).forEach((el) => el.remove());
  }
  replaceSpecialElements(cloned, doc);

  return collapseWhitespacePreservingBreaks(cloned.textContent ?? "");
}

export function stripQuestionPrefix(text) {
  let result = text.replace(/^\s*\d+\s*[.．、)）]\s*/, "").trim();
  while (TYPE_PREFIX_PATTERN.test(result) || SCORE_ONLY_PREFIX_PATTERN.test(result)) {
    result = result
      .replace(TYPE_PREFIX_PATTERN, "")
      .replace(SCORE_ONLY_PREFIX_PATTERN, "")
      .trim();
  }
  return result;
}

function resolveImageUrl(img, baseUrl) {
  const rawSrc =
    img.getAttribute("data-original") ||
    img.getAttribute("data-src") ||
    img.getAttribute("src") ||
    "";
  const trimmed = rawSrc.trim();
  if (!trimmed || trimmed.startsWith("javascript:")) return "";

  try {
    return new URL(trimmed, baseUrl || "https://mooc1.chaoxing.com/").href;
  } catch {
    return trimmed;
  }
}

function isDecorImage(img) {
  if (isHiddenInlineStyle(img) || img.closest(".element-invisible-hidden, [hidden]")) {
    return true;
  }
  const width = Number(img.naturalWidth || img.width || img.getAttribute("width") || 0);
  const height = Number(img.naturalHeight || img.height || img.getAttribute("height") || 0);
  if (width > 0 && height > 0 && width < MIN_CONTENT_IMAGE_PX && height < MIN_CONTENT_IMAGE_PX) {
    return true;
  }
  return false;
}

export function extractNodeImages(node, baseUrl = "") {
  if (!node) return [];
  const images = [];
  const seen = new Set();

  for (const img of node.querySelectorAll("img")) {
    if (isDecorImage(img)) continue;
    const src = resolveImageUrl(img, baseUrl);
    if (!src || seen.has(src)) continue;
    seen.add(src);
    images.push({
      src,
      alt: (img.getAttribute("alt") ?? "").trim(),
      width: Number(img.naturalWidth || img.width || img.getAttribute("width") || 0) || null,
      height: Number(img.naturalHeight || img.height || img.getAttribute("height") || 0) || null
    });
  }
  return images;
}

export function detectEncryptedFont(root) {
  if (!root) return false;
  if (root.querySelector?.(".font-cxsecret")) return true;
  const sampleText = (root.body?.textContent ?? root.textContent ?? "").slice(0, 8000);
  return PUA_CHAR_PATTERN.test(sampleText);
}

export function sanitizeFilename(value) {
  const cleaned = String(value ?? "")
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/[\u0000-\u001f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/g, "");

  if (!cleaned) return "学习通作业";
  const safeName = WINDOWS_RESERVED_NAME.test(cleaned) ? `${cleaned}_` : cleaned;
  return safeName.slice(0, MAX_FILENAME_LENGTH).trim() || "学习通作业";
}
