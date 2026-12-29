import { hasExportableAnswer } from "./question-filter.js";

export function auditExportQuality({
  questions = [],
  works = null,
  answerMode = "inline",
  useFallback = false,
  loadedImageCount = 0,
  failedImageCount = 0,
  skippedNoAnswerCount = 0,
  removedDuplicates = 0,
  failedWorkCount = 0
} = {}) {
  const allQuestions = works ? works.flatMap((w) => w?.questions ?? []) : questions;
  let missingAnswerCount = 0;
  let tableCount = 0;
  const seenSharedTableIds = new Set();

  for (const q of allQuestions) {
    if (answerMode !== "none" && !hasExportableAnswer(q, useFallback)) {
      missingAnswerCount += 1;
    }
    tableCount += q.titleTables?.length ?? 0;
    if (q.sharedContext?.tables?.length) {
      const scId = q.sharedContext.id || q.sharedContext.text || "";
      if (!seenSharedTableIds.has(scId)) {
        seenSharedTableIds.add(scId);
        tableCount += q.sharedContext.tables.length;
      }
    }
  }

  const hasEncryptedWarning = works
    ? works.some((w) => w?.stats?.hasEncryptedFont)
    : false;

  return {
    totalQuestions: allQuestions.length,
    missingAnswerCount,
    tableCount,
    loadedImageCount,
    failedImageCount,
    skippedNoAnswerCount,
    removedDuplicates,
    failedWorkCount,
    hasEncryptedWarning
  };
}

export function formatExportQualitySuffix(audit) {
  if (!audit) return "";
  const notes = [];
  if (audit.loadedImageCount > 0) notes.push(`含 ${audit.loadedImageCount} 张图`);
  if (audit.tableCount > 0) notes.push(`含 ${audit.tableCount} 个表格`);
  if (audit.skippedNoAnswerCount > 0) notes.push(`已跳过 ${audit.skippedNoAnswerCount} 题无答案`);
  if (audit.removedDuplicates > 0) notes.push(`已去重 ${audit.removedDuplicates} 题`);
  if (audit.missingAnswerCount > 0) notes.push(`${audit.missingAnswerCount} 题缺答案`);
  if (audit.failedImageCount > 0) notes.push(`${audit.failedImageCount} 张图失败已占位`);
  if (audit.failedWorkCount > 0) notes.push(`${audit.failedWorkCount} 份抓取失败`);
  if (audit.hasEncryptedWarning) notes.push("含加密字建议抽查");
  return notes.length ? `（${notes.join("，")}）` : "";
}
