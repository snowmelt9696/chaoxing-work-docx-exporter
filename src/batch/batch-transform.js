function normalizeKeyText(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[\s，。、；：！？（）()【】[\].,;:!?'"“”‘’\-—_]/g, "");
}

export function buildQuestionFingerprint(question) {
  const titleKey = normalizeKeyText(question.title);
  const optionsKey = (question.optionItems?.length
    ? question.optionItems.map((item) => normalizeKeyText(item.text || item.fullText))
    : (question.options ?? []).map((opt) => normalizeKeyText(opt.replace(/^[A-J]\.\s*/i, "")))
  ).join("|");
  const imageKey = (question.titleImages ?? []).map((img) => img.src).join("|");
  return `${titleKey}::${optionsKey}::${imageKey}`;
}

export function prepareBatchWorks(works, options = {}) {
  const { reverseOrder = false, wrongOnly = false, deduplicate = false } = options;
  const ordered = reverseOrder ? [...works].reverse() : [...works];
  const seenFingerprints = new Set();

  const processed = [];
  let totalQuestions = 0;
  let removedDuplicates = 0;
  let skippedEmptyWorks = 0;

  for (const work of ordered) {
    const kept = [];
    for (const question of work.questions ?? []) {
      if (wrongOnly && !question.isMyAnswerWrong) continue;

      if (deduplicate) {
        const fingerprint = buildQuestionFingerprint(question);
        if (seenFingerprints.has(fingerprint)) {
          removedDuplicates += 1;
          continue;
        }
        seenFingerprints.add(fingerprint);
      }

      kept.push({ ...question, number: kept.length + 1 });
    }

    if (!kept.length) {
      skippedEmptyWorks += 1;
      continue;
    }

    totalQuestions += kept.length;
    processed.push({ ...work, questions: kept });
  }

  return {
    works: processed,
    totalQuestions,
    removedDuplicates,
    skippedEmptyWorks
  };
}
