import { filterAndOrderQuestions, hasExportableAnswer, isObjectiveType } from "../content/question-filter.js";

function normalizeKeyText(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[\s，。、；：！？（）()【】[\].,;:!?'"“”‘’\-—_]/g, "");
}

function normalizeImageKey(src) {
  const raw = String(src ?? "").trim();
  if (!raw) return "";
  if (raw.startsWith("data:")) return `data:${raw.length}:${raw.slice(-24)}`;
  try {
    const parsed = new URL(raw);
    return `${parsed.origin}${parsed.pathname}`.toLowerCase();
  } catch {
    return raw.toLowerCase();
  }
}

function buildQuestionFingerprint(question) {
  // B1/共用选项题的选项顺序可能随机打乱，将共享选项纳入排序后的 optionsKey，避免漏去重
  const sharedTextKey = question.sharedOptionItems?.length
    ? ""
    : normalizeKeyText(question.sharedContext?.text ?? "");
  const sharedImgKey = (question.sharedContext?.images ?? []).map((img) => normalizeImageKey(img.src)).join(",");
  const sharedKey = sharedImgKey ? `${sharedTextKey}[${sharedImgKey}]` : sharedTextKey;
  const titleKey = normalizeKeyText(question.title);
  const rawOptionList = question.optionItems?.length
    ? question.optionItems.map((item) => {
        const txt = normalizeKeyText(item.text || item.fullText);
        const imgs = (item.images ?? []).map((img) => normalizeImageKey(img.src)).join(",");
        return imgs ? `${txt}[${imgs}]` : txt;
      })
    : question.sharedOptionItems?.length
      ? question.sharedOptionItems.map((item) => normalizeKeyText(item.text || item.fullText))
      : (question.options ?? []).map((opt) => normalizeKeyText(opt.replace(/^[A-J]\.\s*/i, "")));
  const optionsKey = rawOptionList.sort().join("|");
  const imageKey = (question.titleImages ?? []).map((img) => normalizeImageKey(img.src)).join("|");
  return `${sharedKey}::${titleKey}::${optionsKey}::${imageKey}`;
}

function mergeDuplicateQuestionMeta(kept, incoming) {
  if (!kept.answer && incoming.answer) {
    kept.answer = incoming.answer;
    kept.answerCompact = incoming.answerCompact;
    if (incoming.answerRuns) kept.answerRuns = incoming.answerRuns;
  }
  if (!kept.myAnswer && incoming.myAnswer) {
    kept.myAnswer = incoming.myAnswer;
    kept.myAnswerCompact = incoming.myAnswerCompact;
    if (incoming.myAnswerRuns) kept.myAnswerRuns = incoming.myAnswerRuns;
  }
  if (!kept.titleTables?.length && incoming.titleTables?.length) {
    kept.titleTables = incoming.titleTables;
    kept.titleNoTables = incoming.titleNoTables;
    if (incoming.titleNoTablesRuns) kept.titleNoTablesRuns = incoming.titleNoTablesRuns;
  }
  if (incoming.isMyAnswerWrong) {
    kept.isMyAnswerWrong = true;
    kept.isMyAnswerCorrect = false;
  } else if (!kept.isMyAnswerWrong && incoming.isMyAnswerCorrect) {
    kept.isMyAnswerCorrect = true;
  }
}

export function prepareBatchWorks(works, options = {}) {
  const {
    reverseOrder = false,
    wrongOnly = false,
    skipNoAnswer = false,
    answerMode = "inline",
    useCorrectMyAnswerFallback = false,
    deduplicate = false,
    typeScope = "all",
    shuffle = false,
    rng = Math.random
  } = options;
  const enforceAnswer = Boolean(skipNoAnswer) && answerMode !== "none";
  const ordered = reverseOrder ? [...works].reverse() : [...works];
  const seenByFingerprint = new Map();

  const processed = [];
  let totalQuestions = 0;
  let removedDuplicates = 0;
  let skippedNoAnswerCount = 0;
  let skippedEmptyWorks = 0;

  for (const work of ordered) {
    const kept = [];
    for (const question of work.questions ?? []) {
      if (wrongOnly && !question.isMyAnswerWrong) continue;
      if (enforceAnswer && !hasExportableAnswer(question, useCorrectMyAnswerFallback)) {
        skippedNoAnswerCount += 1;
        continue;
      }
      if (typeScope === "objective" && !isObjectiveType(question.type)) continue;
      if (typeScope === "subjective" && isObjectiveType(question.type)) continue;

      if (deduplicate) {
        const fingerprint = buildQuestionFingerprint(question);
        const existing = seenByFingerprint.get(fingerprint);
        if (existing) {
          mergeDuplicateQuestionMeta(existing, question);
          removedDuplicates += 1;
          continue;
        }
        const clone = { ...question, number: kept.length + 1 };
        seenByFingerprint.set(fingerprint, clone);
        kept.push(clone);
        continue;
      }

      kept.push({ ...question, number: kept.length + 1 });
    }

    if (!kept.length) {
      skippedEmptyWorks += 1;
      continue;
    }

    const finalQuestions = shuffle
      ? filterAndOrderQuestions(kept, { shuffle: true, rng })
      : kept;
    totalQuestions += finalQuestions.length;
    processed.push({ ...work, questions: finalQuestions });
  }

  return {
    works: processed,
    totalQuestions,
    removedDuplicates,
    skippedNoAnswerCount,
    skippedEmptyWorks
  };
}
