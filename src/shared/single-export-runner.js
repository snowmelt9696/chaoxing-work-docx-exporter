import {
  buildAltExportFilename,
  formatWorkAnkiTsv,
  formatWorkMarkdown,
  formatWorkPlainText
} from "../content/alt-export.js";
import { downloadWorkDocument } from "../content/docx-export.js";
import { loadWorkImages } from "../content/image-loader.js";
import { buildExamPrintHtml, openPrintExamView } from "../content/print-export.js";
import { filterAndOrderQuestions } from "../content/question-filter.js";
import { copyPlainText, triggerTextDownload } from "./browser-io.js";

export function buildSingleExportOptions(state) {
  return {
    answerMode: state.answerMode,
    useCorrectMyAnswerFallback: Boolean(state.useCorrectMyAnswerFallback ?? state.useFallback),
    answerLettersOnly: Boolean(state.answerLettersOnly),
    wrongOnly: Boolean(state.wrongOnly),
    skipNoAnswer: Boolean(state.skipNoAnswer),
    allowedTypes: state.selectedTypes,
    shuffle: Boolean(state.shuffle),
    highlightKeywords: Boolean(state.highlightKeywords),
    compactLayout: Boolean(state.compactLayout),
    clozeMode: Boolean(state.clozeMode)
  };
}

async function loadSingleWorkImages({ work, imageFetcher = null, frameFetcher = null, onStatus }) {
  const totalImages = work?.stats?.imageCount ?? 0;
  if (!totalImages) return { imageMap: new Map(), loadedCount: 0, failedCount: 0 };
  onStatus?.(`正在抓取图片 0/${totalImages}…`);
  return loadWorkImages(work, {
    ...(imageFetcher ? { fetcher: imageFetcher } : {}),
    ...(frameFetcher ? { frameFetcher } : {}),
    onProgress: ({ completed, total }) => onStatus?.(`正在抓取图片 ${completed}/${total}…`)
  });
}

export function countSingleFilteredQuestions(work, state) {
  if (!work?.questions?.length) return work?.stats?.total ?? 0;
  return filterAndOrderQuestions(work.questions, buildSingleExportOptions(state)).length;
}

export async function exportSingleWorkDocx({ work, state, imageFetcher = null, frameFetcher = null, onStatus }) {
  const opts = buildSingleExportOptions(state);
  const filteredCount = filterAndOrderQuestions(work.questions, opts).length;
  if (!filteredCount) throw new Error("当前筛选条件下没有可导出的题目。");

  const imgRes = await loadSingleWorkImages({ work, imageFetcher, frameFetcher, onStatus });
  onStatus?.("正在生成 DOCX…");
  await downloadWorkDocument(work, { ...opts, imageMap: imgRes.imageMap });
  return { filteredCount, ...imgRes };
}

export async function exportSingleWorkQuick({ kind, work, state, imageFetcher = null, frameFetcher = null, onStatus }) {
  const opts = buildSingleExportOptions(state);
  if (!filterAndOrderQuestions(work.questions, opts).length) {
    throw new Error("当前筛选条件下没有可导出的题目。");
  }

  if (kind === "print") {
    onStatus?.("正在准备打印 / 存 PDF 视图…");
    const { imageMap } = await loadSingleWorkImages({ work, imageFetcher, frameFetcher, onStatus });
    await openPrintExamView(buildExamPrintHtml(work, { ...opts, imageMap }));
    return "已打开打印 / 存为 PDF 对话框。";
  }

  if (kind === "copy") {
    await copyPlainText(formatWorkPlainText(work, opts));
    return "已复制到剪贴板，可直接粘贴到笔记或 AI 工具。";
  }

  const isAnki = kind === "anki";
  const text = isAnki ? formatWorkAnkiTsv(work, opts) : formatWorkMarkdown(work, opts);
  const filename = buildAltExportFilename(work.documentTitle, { ...opts, kind });
  triggerTextDownload(text, filename, isAnki ? "text/plain;charset=utf-8" : "text/markdown;charset=utf-8");
  return isAnki
    ? "已开始下载 Anki 记忆卡（可直接导入 Anki）。"
    : "已开始下载 Markdown 文件。";
}
