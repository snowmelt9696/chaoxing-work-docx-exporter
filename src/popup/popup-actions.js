import {
  buildAltExportFilename,
  formatWorkAnkiTsv,
  formatWorkMarkdown,
  formatWorkPlainText,
  triggerTextDownload
} from "../content/alt-export.js";
import { loadWorkImages } from "../content/image-loader.js";
import { buildExamPrintHtml, openPrintExamView } from "../content/print-export.js";
import { filterAndOrderQuestions } from "../content/question-filter.js";
import { buildOfflineQuizHtml } from "../content/quiz-export.js";
import { createFrameImageFetcher } from "./tab-bridge.js";

export function buildPopupExportOpts(state) {
  return {
    answerMode: state.answerMode,
    useCorrectMyAnswerFallback: state.useCorrectMyAnswerFallback,
    wrongOnly: state.wrongOnly,
    allowedTypes: state.selectedTypes,
    shuffle: state.shuffle,
    highlightKeywords: state.highlightKeywords,
    compactLayout: state.compactLayout
  };
}

export async function loadPopupImages(state, setStatus) {
  if (!state.work?.stats?.imageCount) {
    return { imageMap: new Map(), loadedCount: 0, failedCount: 0 };
  }
  setStatus(`正在抓取图片 0/${state.work.stats.imageCount}…`);
  const frameFetcher = createFrameImageFetcher(state.activeTabId, state.activeFrameId);
  return loadWorkImages(state.work, {
    frameFetcher,
    onProgress: ({ completed, total }) => {
      setStatus(`正在抓取图片 ${completed}/${total}…`);
    }
  });
}

export async function runPopupQuickExport({ kind, state, setStatus }) {
  const opts = buildPopupExportOpts(state);
  if (!filterAndOrderQuestions(state.work.questions, opts).length) {
    throw new Error("当前筛选条件下没有可导出的题目。");
  }

  if (kind === "print" || kind === "quiz") {
    const { imageMap } = await loadPopupImages(state, setStatus);
    if (kind === "print") {
      await openPrintExamView(buildExamPrintHtml(state.work, { ...opts, imageMap }));
      setStatus("已打开打印 / 存为 PDF 对话框。");
    } else {
      const html = buildOfflineQuizHtml(state.work, { ...opts, imageMap });
      const filename = buildAltExportFilename(state.work.documentTitle, { ...opts, kind: "quiz" });
      triggerTextDownload(html, filename, "text/html;charset=utf-8");
      setStatus("已开始下载离线互动刷题 HTML（双击即可自测刷题）。");
    }
    return;
  }

  if (kind === "copy") {
    await navigator.clipboard.writeText(formatWorkPlainText(state.work, opts));
    setStatus("已复制到剪贴板，可直接粘贴到笔记或 AI 工具。");
    return;
  }

  const isAnki = kind === "anki";
  const text = isAnki ? formatWorkAnkiTsv(state.work, opts) : formatWorkMarkdown(state.work, opts);
  const filename = buildAltExportFilename(state.work.documentTitle, { ...opts, kind });
  triggerTextDownload(text, filename, isAnki ? "text/plain;charset=utf-8" : "text/markdown;charset=utf-8");
  setStatus(isAnki ? "已开始下载 Anki 记忆卡（可直接导入 Anki）。" : "已开始下载 Markdown 文件。");
}
