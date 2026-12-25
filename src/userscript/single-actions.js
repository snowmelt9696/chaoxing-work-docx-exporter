import {
  buildAltExportFilename,
  formatWorkAnkiTsv,
  formatWorkMarkdown,
  formatWorkPlainText,
  triggerTextDownload
} from "../content/alt-export.js";
import { downloadWorkDocument } from "../content/docx-export.js";
import { loadWorkImages } from "../content/image-loader.js";
import { buildExamPrintHtml, openPrintExamView } from "../content/print-export.js";
import { filterAndOrderQuestions } from "../content/question-filter.js";

function buildSingleOpts(state) {
  return {
    answerMode: state.answerMode,
    useCorrectMyAnswerFallback: state.useFallback,
    wrongOnly: state.wrongOnly,
    allowedTypes: state.selectedTypes,
    shuffle: state.shuffle,
    highlightKeywords: Boolean(state.highlightKeywords),
    compactLayout: Boolean(state.compactLayout),
    clozeMode: Boolean(state.clozeMode)
  };
}

async function fetchSingleImageMap(initialWork, state, imageFetcher, rerender) {
  if (!initialWork.stats.imageCount) return new Map();
  const res = await loadWorkImages(initialWork, {
    ...(imageFetcher ? { fetcher: imageFetcher } : {}),
    onProgress: ({ completed, total }) => {
      state.statusText = `正在抓取图片 ${completed}/${total}…`;
      rerender();
    }
  });
  return res.imageMap;
}

export async function runSingleExport({ initialWork, state, imageFetcher, rerender }) {
  state.running = true;
  state.statusIsError = false;
  state.statusText = "正在准备导出…";
  rerender();
  try {
    const opts = buildSingleOpts(state);
    const count = filterAndOrderQuestions(initialWork.questions, opts).length;
    if (!count) throw new Error("当前筛选条件下没有可导出的题目。");

    const imageMap = await fetchSingleImageMap(initialWork, state, imageFetcher, rerender);
    state.statusText = "正在生成 DOCX…";
    rerender();
    await downloadWorkDocument(initialWork, { ...opts, imageMap });
    state.statusText = `已开始下载，共 ${count} 题。`;
  } catch (error) {
    state.statusIsError = true;
    state.statusText = `导出失败：${error.message}`;
  } finally {
    state.running = false;
    rerender();
  }
}

export async function runQuickSingleAction({ kind, initialWork, state, imageFetcher, rerender }) {
  const opts = buildSingleOpts(state);
  state.statusIsError = false;
  try {
    if (!filterAndOrderQuestions(initialWork.questions, opts).length) {
      throw new Error("当前筛选条件下没有可导出的题目。");
    }
    if (kind === "print") {
      state.running = true;
      state.statusText = "正在准备打印 / 存 PDF 视图…";
      rerender();
      const imageMap = await fetchSingleImageMap(initialWork, state, imageFetcher, rerender);
      await openPrintExamView(buildExamPrintHtml(initialWork, { ...opts, imageMap }));
      state.statusText = "已打开打印 / 存为 PDF 对话框。";
    } else if (kind === "copy") {
      const plain = formatWorkPlainText(initialWork, opts);
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(plain);
      else throw new Error("当前浏览器不支持剪贴板写入");
      state.statusText = "已复制题库文本到剪贴板。";
    } else {
      const isAnki = kind === "anki";
      const text = isAnki ? formatWorkAnkiTsv(initialWork, opts) : formatWorkMarkdown(initialWork, opts);
      const name = buildAltExportFilename(initialWork.documentTitle, { ...opts, kind });
      triggerTextDownload(text, name, isAnki ? "text/plain;charset=utf-8" : "text/markdown;charset=utf-8");
      state.statusText = isAnki ? "已开始下载 Anki 记忆卡导入文件。" : "已开始下载 Markdown 文件。";
    }
  } catch (error) {
    state.statusIsError = true;
    state.statusText = `操作失败：${error.message}`;
  } finally {
    state.running = false;
    rerender();
  }
}
