export const VALID_ANSWER_MODES = new Set(["inline", "end", "none"]);
const VALID_PACK_MODES = new Set(["merged", "zip", "print", "markdown", "anki"]);

const ANSWER_MODE_SUFFIX = {
  inline: "含答案",
  end: "文末答案",
  none: "无答案"
};

const DEFAULT_EXPORT_PREFS = Object.freeze({
  answerMode: "inline",
  packMode: "merged",
  reverseOrder: false,
  typeScope: "all",
  deduplicate: false,
  wrongOnly: false,
  shuffle: false,
  highlightKeywords: false,
  compactLayout: false,
  clozeMode: false,
  skipNoAnswer: false,
  answerLettersOnly: false,
  useFallback: false
});

export function normalizeAnswerMode(mode) {
  return VALID_ANSWER_MODES.has(mode) ? mode : "inline";
}

export function normalizeExportPrefs(raw = {}) {
  const merged = { ...DEFAULT_EXPORT_PREFS, ...(raw ?? {}) };
  merged.answerMode = normalizeAnswerMode(merged.answerMode);
  if (!VALID_PACK_MODES.has(merged.packMode)) merged.packMode = "merged";
  return merged;
}

export function getAnswerModeSuffix(answerMode) {
  return ANSWER_MODE_SUFFIX[answerMode] ?? ANSWER_MODE_SUFFIX.inline;
}

export function buildFilenameTags({ wrongOnly = false, shuffle = false, clozeMode = false } = {}) {
  return `${wrongOnly ? "-错题本" : ""}${shuffle ? "-乱序模拟" : ""}${clozeMode ? "-挖空速背" : ""}`;
}

export function getListKindMeta(listKind) {
  if (listKind === "exam") return { label: "考试列表", noun: "考试", batchNoun: "考试" };
  if (listKind === "chapter") return { label: "章节目录", noun: "章节", batchNoun: "章节测验" };
  return { label: "作业列表", noun: "作业", batchNoun: "作业" };
}
