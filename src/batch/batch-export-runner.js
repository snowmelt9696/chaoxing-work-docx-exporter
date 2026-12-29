import {
  buildAltExportFilename,
  formatBatchAnkiTsv,
  formatBatchMarkdown,
  triggerTextDownload
} from "../content/alt-export.js";
import { loadWorkImages } from "../content/image-loader.js";
import { buildExamPrintHtml, openPrintExamView } from "../content/print-export.js";
import { buildBatchFilterOptions } from "../shared/export-config.js";
import {
  buildBatchZipFilename,
  buildMergedFilename,
  createBatchZipBlob,
  createMergedDocumentBlob,
  triggerBlobDownload
} from "./batch-docx.js";
import { prepareBatchWorks } from "./batch-transform.js";

const MAX_IMAGE_CACHE_ENTRIES = 300;

export function putImageCacheEntry(cache, key, value, maxEntries = MAX_IMAGE_CACHE_ENTRIES) {
  if (!cache || !key) return;
  if (cache.has(key)) cache.delete(key);
  cache.set(key, value);
  while (cache.size > maxEntries) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    const evicted = cache.get(oldestKey);
    if (evicted && "_dataUrl" in evicted) delete evicted._dataUrl;
    cache.delete(oldestKey);
  }
}

async function loadMissingImages(works, imageCache, setProgress, imageFetcher) {
  const combinedQuestions = works.flatMap((work) => work.questions);
  const runImageMap = new Map();
  const collectNeeded = (imgs) => {
    const missing = [];
    for (const img of imgs ?? []) {
      if (!img?.src) continue;
      if (imageCache.has(img.src)) runImageMap.set(img.src, imageCache.get(img.src));
      else missing.push(img);
    }
    return missing;
  };
  const uncachedQuestions = combinedQuestions.map((q) => ({
    sharedContext: q.sharedContext ? { images: collectNeeded(q.sharedContext.images) } : null,
    titleImages: collectNeeded(q.titleImages),
    optionItems: (q.optionItems ?? []).map((opt) => ({ images: collectNeeded(opt.images) }))
  }));

  const pendingImages = uncachedQuestions.reduce(
    (sum, q) =>
      sum +
      (q.sharedContext?.images?.length ?? 0) +
      q.titleImages.length +
      q.optionItems.reduce((acc, opt) => acc + opt.images.length, 0),
    0
  );

  if (pendingImages > 0) {
    setProgress(`正在抓取题目图片 0/${pendingImages}…`, 72);
    const { imageMap } = await loadWorkImages(
      { questions: uncachedQuestions },
      {
        ...(imageFetcher ? { fetcher: imageFetcher } : {}),
        onProgress: ({ completed, total }) => {
          setProgress(`正在抓取图片 ${completed}/${total}…`, 72 + (completed / total) * 18);
        }
      }
    );
    for (const [src, resolved] of imageMap.entries()) {
      runImageMap.set(src, resolved);
      putImageCacheEntry(imageCache, src, resolved);
    }
  }
  return runImageMap;
}

export async function generateBatchExport({
  works,
  failedCount,
  config,
  imageCache,
  setProgress,
  imageFetcher = null
}) {
  const prepared = prepareBatchWorks(works, buildBatchFilterOptions(config));

  if (!prepared.works.length) {
    const reason = config.wrongOnly
      ? "所选项目中未检测到符合条件的错题。"
      : config.skipNoAnswer && config.answerMode !== "none"
        ? "所选项目中没有包含答案的题目（已开启跳过无答案题目）。"
        : "所选项目无可导出题目（请检查题型筛选）。";
    setProgress(reason, 0);
    return;
  }

  if (config.packMode === "print") {
    const imageMap = await loadMissingImages(prepared.works, imageCache, setProgress, imageFetcher);
    setProgress("正在准备考卷风打印 / 存 PDF 视图…", 94);
    const html = buildExamPrintHtml(prepared.works, {
      docTitle: `${config.courseName || "学习通题库"}-合集(${prepared.works.length}份)`,
      answerMode: config.answerMode,
      useCorrectMyAnswerFallback: config.useFallback,
      answerLettersOnly: Boolean(config.answerLettersOnly),
      highlightKeywords: Boolean(config.highlightKeywords),
      compactLayout: Boolean(config.compactLayout),
      clozeMode: Boolean(config.clozeMode),
      imageMap
    });
    await openPrintExamView(html);
  } else if (config.packMode === "markdown" || config.packMode === "anki") {
    const isAnki = config.packMode === "anki";
    setProgress(isAnki ? "正在生成 Anki 记忆卡导入文件…" : "正在生成合集 Markdown…", 94);
    const text = isAnki
      ? formatBatchAnkiTsv(prepared.works, config.courseName, {
          useCorrectMyAnswerFallback: config.useFallback,
          answerLettersOnly: Boolean(config.answerLettersOnly),
          clozeMode: Boolean(config.clozeMode)
        })
      : formatBatchMarkdown(prepared.works, config.courseName, {
          answerMode: config.answerMode,
          useCorrectMyAnswerFallback: config.useFallback,
          answerLettersOnly: Boolean(config.answerLettersOnly),
          clozeMode: Boolean(config.clozeMode)
        });
    const filename = buildAltExportFilename(config.courseName, {
      answerMode: config.answerMode,
      wrongOnly: config.wrongOnly,
      shuffle: Boolean(config.shuffle),
      clozeMode: Boolean(config.clozeMode),
      kind: config.packMode,
      workCount: prepared.works.length
    });
    triggerTextDownload(text, filename, isAnki ? "text/plain;charset=utf-8" : "text/markdown;charset=utf-8");
  } else {
    const imageMap = await loadMissingImages(prepared.works, imageCache, setProgress, imageFetcher);
    const exportOpts = {
      answerMode: config.answerMode,
      useCorrectMyAnswerFallback: config.useFallback,
      answerLettersOnly: Boolean(config.answerLettersOnly),
      highlightKeywords: Boolean(config.highlightKeywords),
      compactLayout: Boolean(config.compactLayout),
      clozeMode: Boolean(config.clozeMode),
      imageMap
    };
    const nameFlags = {
      wrongOnly: config.wrongOnly,
      shuffle: Boolean(config.shuffle),
      clozeMode: Boolean(config.clozeMode)
    };

    if (config.packMode === "merged") {
      setProgress("正在生成带大纲目录的合集 DOCX…", 94);
      const blob = await createMergedDocumentBlob(prepared.works, {
        ...exportOpts,
        courseName: config.courseName
      });
      const filename = buildMergedFilename(
        config.courseName,
        prepared.works.length,
        config.answerMode,
        nameFlags
      );
      triggerBlobDownload(blob, filename);
    } else {
      setProgress("正在打包独立 DOCX 到 ZIP…", 90);
      const blob = await createBatchZipBlob(prepared.works, {
        ...exportOpts,
        onPackProgress: ({ completed, total }) => {
          setProgress(`正在打包 DOCX ${completed}/${total}…`, 90 + (completed / total) * 9);
        }
      });
      const filename = buildBatchZipFilename(
        config.courseName,
        prepared.works.length,
        config.answerMode,
        nameFlags
      );
      triggerBlobDownload(blob, filename);
    }
  }

  const notes = [];
  if (prepared.skippedNoAnswerCount > 0) notes.push(`已跳过 ${prepared.skippedNoAnswerCount} 道无答案题`);
  if (prepared.removedDuplicates > 0) notes.push(`已去重 ${prepared.removedDuplicates} 题`);
  if (failedCount > 0) notes.push(`${failedCount} 份抓取失败`);
  const suffix = notes.length ? `（${notes.join("，")}）` : "";
  setProgress(
    `导出完成！共 ${prepared.works.length} 份 / ${prepared.totalQuestions} 题${suffix}，已开始下载。`,
    100
  );
}
