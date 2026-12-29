const OBJECTIVE_TYPES = new Set([
  "单选题", "多选题", "判断题",
  "B1型题", "共用选项题", "配伍选择题", "配伍题", "B型题",
  "A1型题", "A2型题", "A3型题", "A4型题", "A3/A4型题", "X型题",
  "选词填空", "连线题", "配对题", "匹配题", "排序题"
]);

export function isObjectiveType(type) {
  return OBJECTIVE_TYPES.has(String(type ?? "").trim());
}

export function hasExportableAnswer(question, useCorrectMyAnswerFallback = false) {
  if (String(question?.answer ?? "").trim()) return true;
  return Boolean(
    useCorrectMyAnswerFallback && question?.isMyAnswerCorrect && String(question?.myAnswer ?? "").trim()
  );
}

function matchesTypeFilter(question, { typeScope = "all", allowedTypes = null }) {
  if (allowedTypes instanceof Set && allowedTypes.size > 0) {
    return allowedTypes.has(question.type || "未识别题型");
  }
  if (typeScope === "objective") return isObjectiveType(question.type);
  if (typeScope === "subjective") return !isObjectiveType(question.type);
  return true;
}

function groupAtomicBlocks(questions) {
  const blocks = [];
  let currentSharedId = "";

  for (const question of questions) {
    const sharedId = question.sharedContext?.id ?? "";
    if (sharedId && sharedId === currentSharedId && blocks.length > 0) {
      blocks[blocks.length - 1].push(question);
    } else {
      currentSharedId = sharedId;
      blocks.push([question]);
    }
  }
  return blocks;
}

function shuffleQuestionBlocks(questions, rng = Math.random) {
  const blocks = groupAtomicBlocks(questions);
  for (let i = blocks.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = blocks[i];
    blocks[i] = blocks[j];
    blocks[j] = tmp;
  }
  return blocks.flat();
}

export function groupQuestionsByType(questions) {
  const blocks = groupAtomicBlocks(questions ?? []);
  const groups = [];
  const byType = new Map();
  for (const block of blocks) {
    const distinctBlockTypes = new Set(block.map((q) => q.type || "未识别题型"));
    const key =
      block.length > 1 && block[0]?.sharedContext?.id && distinctBlockTypes.size > 1
        ? "复合题"
        : (block[0]?.type || "未识别题型");
    if (!byType.has(key)) {
      const bucket = { type: key, items: [] };
      byType.set(key, bucket);
      groups.push(bucket);
    }
    byType.get(key).items.push(...block);
  }
  return groups;
}

export function filterAndOrderQuestions(questions, options = {}) {
  const {
    wrongOnly = false,
    skipNoAnswer = false,
    answerMode = "inline",
    useCorrectMyAnswerFallback = false,
    typeScope = "all",
    allowedTypes = null,
    shuffle = false,
    rng = Math.random
  } = options;

  const enforceAnswer = Boolean(skipNoAnswer) && answerMode !== "none";
  let filtered = (questions ?? []).filter((question) => {
    if (wrongOnly && !question.isMyAnswerWrong) return false;
    if (enforceAnswer && !hasExportableAnswer(question, useCorrectMyAnswerFallback)) return false;
    return matchesTypeFilter(question, { typeScope, allowedTypes });
  });

  if (shuffle && filtered.length > 1) {
    filtered = shuffleQuestionBlocks(filtered, rng);
  }

  return filtered.map((question, index) => ({ ...question, number: index + 1 }));
}
