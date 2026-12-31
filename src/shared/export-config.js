export const VALID_ANSWER_MODES = new Set(["inline", "end", "none"]);
const VALID_PACK_MODES = new Set(["merged", "zip", "print", "quiz", "markdown", "anki"]);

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

const GENERIC_WORK_TITLES = new Set(["学习通作业", "作业详情", "查看详情", "当前作业"]);

export function isGenericWorkTitle(title) {
  return !title || GENERIC_WORK_TITLES.has(String(title).trim());
}

export function buildBatchFilterOptions(config, overrides = {}) {
  return {
    reverseOrder: false,
    wrongOnly: Boolean(config?.wrongOnly),
    skipNoAnswer: Boolean(config?.skipNoAnswer),
    answerMode: config?.answerMode ?? "inline",
    useCorrectMyAnswerFallback: Boolean(config?.useFallback ?? config?.useCorrectMyAnswerFallback),
    deduplicate: Boolean(config?.deduplicate),
    typeScope: config?.typeScope ?? "all",
    shuffle: Boolean(config?.shuffle),
    ...overrides
  };
}

export function countActiveBatchMore(state) {
  return (
    (state?.reverseOrder ? 1 : 0) +
    ((state?.typeScope ?? "all") !== "all" ? 1 : 0) +
    (state?.compactLayout ? 1 : 0) +
    (state?.clozeMode ? 1 : 0) +
    (state?.highlightKeywords ? 1 : 0) +
    (state?.shuffle ? 1 : 0) +
    (state?.useFallback && state?.answerMode !== "none" ? 1 : 0)
  );
}

export function countActiveSingleMore(state, totalQuestions = 0) {
  return (
    (state?.compactLayout ? 1 : 0) +
    (state?.clozeMode ? 1 : 0) +
    (state?.highlightKeywords ? 1 : 0) +
    (totalQuestions > 1 && state?.shuffle ? 1 : 0)
  );
}

export function getListKindMeta(listKind) {
  if (listKind === "exam") return { label: "考试列表", noun: "考试", batchNoun: "考试" };
  if (listKind === "chapter") return { label: "章节目录", noun: "章节", batchNoun: "章节测验" };
  return { label: "作业列表", noun: "作业", batchNoun: "作业" };
}
