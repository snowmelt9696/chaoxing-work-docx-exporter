const OBJECTIVE_TYPES = new Set(["单选题", "多选题", "判断题"]);

export function isObjectiveType(type) {
  return OBJECTIVE_TYPES.has(String(type ?? "").trim());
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

export function shuffleQuestionBlocks(questions, rng = Math.random) {
  const blocks = groupAtomicBlocks(questions);
  for (let i = blocks.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = blocks[i];
    blocks[i] = blocks[j];
    blocks[j] = tmp;
  }
  return blocks.flat();
}

export function filterAndOrderQuestions(questions, options = {}) {
  const {
    wrongOnly = false,
    typeScope = "all",
    allowedTypes = null,
    shuffle = false,
    rng = Math.random
  } = options;

  let filtered = (questions ?? []).filter((question) => {
    if (wrongOnly && !question.isMyAnswerWrong) return false;
    return matchesTypeFilter(question, { typeScope, allowedTypes });
  });

  if (shuffle && filtered.length > 1) {
    filtered = shuffleQuestionBlocks(filtered, rng);
  }

  return filtered.map((question, index) => ({ ...question, number: index + 1 }));
}
