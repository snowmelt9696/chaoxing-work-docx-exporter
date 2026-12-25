import { normalizeAnswerMode, normalizeExportPrefs } from "./export-config.js";

const STORAGE_KEY_ANSWER_MODE = "chaoxing_exporter_answer_mode";
const STORAGE_KEY_POPUP_PREFS = "chaoxing_exporter_popup_prefs";
const STORAGE_KEY_BATCH_PREFS = "chaoxing_exporter_batch_prefs";
const STORAGE_KEY_BATCH_SEED = "chaoxing_exporter_batch_seed";

const DEFAULT_POPUP_PREFS = Object.freeze({
  highlightKeywords: false,
  compactLayout: false,
  clozeMode: false,
  answerLettersOnly: false
});

export async function loadPopupPreferences() {
  try {
    const saved = await chrome.storage.local.get(STORAGE_KEY_POPUP_PREFS);
    const raw = saved?.[STORAGE_KEY_POPUP_PREFS] ?? {};
    return {
      highlightKeywords: Boolean(raw.highlightKeywords),
      compactLayout: Boolean(raw.compactLayout),
      clozeMode: Boolean(raw.clozeMode),
      answerLettersOnly: Boolean(raw.answerLettersOnly)
    };
  } catch {
    return { ...DEFAULT_POPUP_PREFS };
  }
}

export async function savePopupPreferences(prefs) {
  try {
    await chrome.storage.local.set({
      [STORAGE_KEY_POPUP_PREFS]: {
        highlightKeywords: Boolean(prefs?.highlightKeywords),
        compactLayout: Boolean(prefs?.compactLayout),
        clozeMode: Boolean(prefs?.clozeMode),
        answerLettersOnly: Boolean(prefs?.answerLettersOnly)
      }
    });
  } catch {
    // 忽略存储写入异常
  }
}

export async function loadSavedAnswerMode() {
  try {
    const saved = await chrome.storage.local.get(STORAGE_KEY_ANSWER_MODE);
    return normalizeAnswerMode(saved?.[STORAGE_KEY_ANSWER_MODE]);
  } catch {
    return "inline";
  }
}

export async function saveAnswerMode(mode) {
  try {
    await chrome.storage.local.set({ [STORAGE_KEY_ANSWER_MODE]: normalizeAnswerMode(mode) });
  } catch {
    // 忽略存储写入异常
  }
}

export async function loadBatchPreferences() {
  try {
    const saved = await chrome.storage.local.get(STORAGE_KEY_BATCH_PREFS);
    return normalizeExportPrefs(saved?.[STORAGE_KEY_BATCH_PREFS]);
  } catch {
    return normalizeExportPrefs();
  }
}

export async function saveBatchPreferences(prefs) {
  try {
    await chrome.storage.local.set({ [STORAGE_KEY_BATCH_PREFS]: prefs });
  } catch {
    // 忽略存储写入异常
  }
}

export async function loadBatchSeed() {
  try {
    const stored = await chrome.storage.local.get(STORAGE_KEY_BATCH_SEED);
    return stored?.[STORAGE_KEY_BATCH_SEED] ?? null;
  } catch {
    return null;
  }
}

export async function saveBatchSeed(seed) {
  await chrome.storage.local.set({ [STORAGE_KEY_BATCH_SEED]: seed });
}
