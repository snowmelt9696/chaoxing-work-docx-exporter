import { annotateMathElements } from "./math-utils.js";
import { annotateMediaElements } from "./media-markers.js";

const QUESTION_TYPE_NAMES = [
  "单选题", "多选题", "判断题", "填空题", "简答题", "论述题", "名词解释", "完形填空",
  "B1型题", "共用选项题", "配伍选择题", "配伍题", "B型题",
  "A3/A4型题", "A1型题", "A2型题", "A2题型", "A3型题", "A4型题", "X型题",
  "阅读理解题", "材料分析题", "材料题", "阅读理解", "计算题", "案例分析", "病例分析题", "综合题",
  "选词填空", "连线题", "配对题", "匹配题", "排序题",
  "单选", "多选", "判断", "填空"
];

const TYPE_GROUP_PATTERN = QUESTION_TYPE_NAMES.join("|");
const TYPE_NORMALIZE_MAP = { 单选: "单选题", 多选: "多选题", 判断: "判断题", 填空: "填空题", A2题型: "A2型题" };

export const QUESTION_TYPE_PATTERN = new RegExp(`(${TYPE_GROUP_PATTERN})`);

const TYPE_PREFIX_PATTERN = new RegExp(
  `^(?:【\\s*(?:${TYPE_GROUP_PATTERN})(?:\\s*[,，]\\s*[^】]*)?\\s*】|[（(]\\s*(?:${TYPE_GROUP_PATTERN})(?:\\s*[,，]\\s*[^）)]*)?\\s*[）)])\\s*`
);
const SCORE_ONLY_PREFIX_PATTERN = /^[（(【]\s*\d+(?:\.\d+)?\s*分\s*[）)】]\s*/;
const HIDDEN_SELECTORS =
  "script,style,noscript,template,.element-invisible-hidden,[hidden],.katex-mathml,.MJX_Assistive_MathML";

const BLANK_PAREN_TOKEN = "__CX_BLANK_PAREN__";
const WINDOWS_RESERVED_NAME = /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;
const MAX_FILENAME_LENGTH = 80;
const MIN_CONTENT_IMAGE_PX = 16;
const PUA_CHAR_PATTERN = /[\uE000-\uF8FF]/;
const ILLEGAL_XML_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;
const SAFE_DATA_IMAGE_PATTERN = /^data:image\/(?:png|jpeg|jpg|gif|webp|bmp);base64,/i;
const NODE_TYPE_TEXT = 3;
const NODE_TYPE_ELEMENT = 1;

export function stripIllegalXmlChars(text) {
  return String(text ?? "")
    .replace(ILLEGAL_XML_CHARS, "")
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "");
}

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
  root.querySelectorAll("br").forEach((br) => br.replaceWith(doc.createTextNode("\n")));
  root.querySelectorAll("input[type='text'], input:not([type])").forEach((input) => input.replaceWith(doc.createTextNode(" ______ ")));
  root.querySelectorAll("p, dd, tr").forEach((block) => {
    if (block.nextSibling) block.after(doc.createTextNode("\n"));
  });
  root.querySelectorAll("td, th").forEach((cell) => {
    if (cell.nextElementSibling?.matches?.("td, th")) cell.after(doc.createTextNode(" | "));
  });
}

function normalizeRawChunk(text) {
  return stripIllegalXmlChars(text)
    .replace(/\u00a0/g, " ")
    .replace(/（\s{2,}）/g, `（${BLANK_PAREN_TOKEN}）`)
    .replace(/\(\s{2,}\)/g, `(${BLANK_PAREN_TOKEN})`)
    .replace(/\r\n?/g, "\n");
}

function collapseWhitespacePreservingBreaks(rawText) {
  return normalizeRawChunk(rawText)
    .split("\n")
    .map((line) => line.replace(/[ \t\f\v]+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .replaceAll(BLANK_PAREN_TOKEN, "    ")
    .trim();
}

function prepareCleanClone(node, removeSelectors = []) {
  const cloned = node.cloneNode(true);
  const doc = node.ownerDocument ?? document;
  if (removeSelectors.length > 0) {
    cloned.querySelectorAll(removeSelectors.join(",")).forEach((el) => el.remove());
  }
  annotateMathElements(cloned, doc);
  pruneInvisibleNodes(cloned);
  annotateMediaElements(cloned, doc);
  replaceSpecialElements(cloned, doc);
  return cloned;
}

export function extractVisibleText(node, removeSelectors = []) {
  if (!node) return "";
  const cloned = prepareCleanClone(node, removeSelectors);
  return collapseWhitespacePreservingBreaks(cloned.textContent ?? "");
}

function normalizeSegmentChunk(text, preserveInnerSpaces = true) {
  const cleaned = normalizeRawChunk(text);
  const collapsed = preserveInnerSpaces
    ? cleaned.replace(/[ \t\f\v]+/g, " ")
    : cleaned.replace(/\s+/g, "");
  return collapsed.replaceAll(BLANK_PAREN_TOKEN, "    ");
}

function hasUnderlineStyle(element) {
  const style = (element.getAttribute?.("style") ?? "").toLowerCase();
  return /text-decoration[^;]*underline/.test(style);
}

function getInlineVerticalAlign(element) {
  const style = (element.getAttribute?.("style") ?? "").toLowerCase();
  if (/vertical-align\s*:\s*super\b/.test(style)) return "super";
  if (/vertical-align\s*:\s*sub\b/.test(style)) return "sub";
  return "";
}

function isSameRunStyle(a, b) {
  return (
    Boolean(a.superScript) === Boolean(b.superScript) &&
    Boolean(a.subScript) === Boolean(b.subScript) &&
    Boolean(a.italics) === Boolean(b.italics) &&
    Boolean(a.underline) === Boolean(b.underline)
  );
}

function walkRichRuns(node, style, out) {
  if (node.nodeType === NODE_TYPE_TEXT) {
    const text = normalizeSegmentChunk(node.nodeValue ?? "", true);
    if (!text) return;
    const prev = out[out.length - 1];
    if (prev && isSameRunStyle(prev, style)) {
      prev.text += text;
    } else {
      out.push({
        text,
        ...(style.superScript ? { superScript: true } : {}),
        ...(style.subScript ? { subScript: true } : {}),
        ...(style.italics ? { italics: true } : {}),
        ...(style.underline ? { underline: true } : {})
      });
    }
    return;
  }

  if (node.nodeType !== NODE_TYPE_ELEMENT) return;
  const tag = node.tagName.toLowerCase();
  const vAlign = getInlineVerticalAlign(node);
  const isSemanticItalic = tag === "em" || (tag === "i" && !node.classList?.length);
  const nextStyle = {
    superScript: style.superScript || tag === "sup" || vAlign === "super",
    subScript: style.subScript || tag === "sub" || vAlign === "sub",
    italics: style.italics || isSemanticItalic,
    underline: style.underline || tag === "u" || tag === "ins" || hasUnderlineStyle(node)
  };
  for (const child of node.childNodes) {
    walkRichRuns(child, nextStyle, out);
  }
}

function trimRichRuns(runs) {
  const cleaned = runs.map((run) => ({ ...run }));
  while (cleaned.length && !cleaned[0].text.trim()) cleaned.shift();
  if (cleaned.length) cleaned[0].text = cleaned[0].text.replace(/^\s+/, "");
  while (cleaned.length && !cleaned[cleaned.length - 1].text.trim()) cleaned.pop();
  if (cleaned.length) {
    cleaned[cleaned.length - 1].text = cleaned[cleaned.length - 1].text.replace(/\s+$/, "");
  }
  return cleaned.filter((run) => run.text.length > 0);
}

export function stripLeadingCharsFromRuns(runs, count) {
  if (!runs?.length || count <= 0) return runs ?? null;
  let remaining = count;
  const result = [];
  for (const run of runs) {
    if (remaining <= 0) {
      result.push({ ...run });
    } else if (remaining >= run.text.length) {
      remaining -= run.text.length;
    } else {
      result.push({ ...run, text: run.text.slice(remaining) });
      remaining = 0;
    }
  }
  return trimRichRuns(result);
}

const RICH_TAG_SELECTOR =
  "sup, sub, em, i:not([class]), u, ins, [style*='underline'], [style*='vertical-align']";

export function extractRichRuns(node, removeSelectors = []) {
  if (!node || !node.querySelector?.(RICH_TAG_SELECTOR)) return null;
  const cloned = prepareCleanClone(node, removeSelectors);
  if (!cloned.querySelector(RICH_TAG_SELECTOR)) return null;

  const runs = [];
  walkRichRuns(cloned, { superScript: false, subScript: false, italics: false, underline: false }, runs);
  const trimmed = trimRichRuns(runs);
  const hasRich = trimmed.some((r) => r.superScript || r.subScript || r.italics || r.underline);
  return hasRich ? trimmed : null;
}

export function stripQuestionPrefix(text) {
  let result = text.replace(/^\s*(?:[（(]\s*\d+\s*[）)]\s*|\d+\s*(?:[.．、)）]\s*|\n\s*))/, "").trim();
  while (TYPE_PREFIX_PATTERN.test(result) || SCORE_ONLY_PREFIX_PATTERN.test(result)) {
    result = result
      .replace(TYPE_PREFIX_PATTERN, "")
      .replace(SCORE_ONLY_PREFIX_PATTERN, "")
      .trim();
  }
  // 清理老师录题时残留在题干开头的二次题号（如 35.女性生殖系统），同时保护 1.5cm / 15.6 岁等小数
  return result.replace(/^\d{1,3}\s*[.．、)）]\s*(?=[\u4e00-\u9fa5（(A-Za-z])/, "").trim();
}

function resolveImageUrl(img, baseUrl) {
  const rawSrc =
    img.getAttribute("data-original") ||
    img.getAttribute("data-src") ||
    img.getAttribute("src") ||
    "";
  const trimmed = rawSrc.trim();
  if (!trimmed) return "";
  if (SAFE_DATA_IMAGE_PATTERN.test(trimmed)) return trimmed;
  if (/^(?:javascript|vbscript|data|file):/i.test(trimmed)) return "";

  try {
    const parsed = new URL(trimmed, baseUrl || "https://mooc1.chaoxing.com/");
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : "";
  } catch {
    return "";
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
