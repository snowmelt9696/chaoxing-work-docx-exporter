import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import JSZip from "jszip";
import { prepareBatchWorks } from "../src/batch/batch-transform.js";
import { formatWorkMarkdown } from "../src/content/alt-export.js";
import { convertQuestionToCloze } from "../src/content/cloze-transform.js";
import { createDocumentBlob } from "../src/content/docx-export.js";
import { extractWork } from "../src/content/extractor.js";
import { loadWorkImages } from "../src/content/image-loader.js";
import { extractNodeTables, renderTableToHtml, renderTableToMarkdown } from "../src/content/media-table-utils.js";
import { buildExamPrintHtml } from "../src/content/print-export.js";

const TINY_PNG_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII=";
const TINY_PNG_DATA_URI = `data:image/png;base64,${TINY_PNG_B64}`;
const TINY_PNG_BYTES = new Uint8Array(Buffer.from(TINY_PNG_B64, "base64"));

test("loadWorkImages decodes inline data URI without network fetch and retries transient HTTP failure once", async () => {
  let networkCalls = 0;
  let remoteAttempts = 0;
  const work = {
    questions: [
      {
        titleImages: [
          { src: TINY_PNG_DATA_URI, alt: "formula" },
          { src: "https://p.ananas.chaoxing.com/star3/origin/retry.png", alt: "ecg" }
        ],
        optionItems: []
      }
    ]
  };

  const result = await loadWorkImages(work, {
    retryDelayMs: 0,
    fetcher: async (url) => {
      networkCalls += 1;
      assert.equal(url.startsWith("data:"), false, "data URI must be decoded in memory");
      remoteAttempts += 1;
      if (remoteAttempts === 1) throw new Error("502 Bad Gateway");
      return { bytes: TINY_PNG_BYTES, mimeType: "image/png", blob: null };
    }
  });

  assert.equal(result.loadedCount, 2);
  assert.equal(result.failedCount, 0);
  assert.equal(networkCalls, 2);
  assert.equal(result.imageMap.get(TINY_PNG_DATA_URI)?.type, "png");
  assert.equal(result.imageMap.get("https://p.ananas.chaoxing.com/star3/origin/retry.png")?.type, "png");
});

test("prepareBatchWorks distinguishes image-only options and normalizes volatile query tokens on dedup", () => {
  const mkImgQ = (optImg, titleImg, flags = {}) => ({
    type: "单选题",
    title: "如图所示，该病变最可能是（ ）",
    titleImages: titleImg ? [{ src: titleImg }] : [],
    optionItems: [
      { label: "A", text: "", fullText: "A.", images: [{ src: optImg }] },
      { label: "B", text: "正常对照", fullText: "B. 正常对照", images: [] }
    ],
    options: ["A.", "B. 正常对照"],
    answer: "A：",
    answerCompact: "A",
    isMyAnswerCorrect: Boolean(flags.correct),
    isMyAnswerWrong: Boolean(flags.wrong)
  });

  const qSlide1 = mkImgQ("https://img.chaoxing.com/slide1.png?t=100", "https://img.chaoxing.com/case.png?t=100", {
    correct: true
  });
  const qSlide2 = mkImgQ("https://img.chaoxing.com/slide2.png?t=100", "https://img.chaoxing.com/case.png?t=100", {
    correct: true
  });
  const qSlide1Dup = mkImgQ("https://img.chaoxing.com/slide1.png?t=999", "https://img.chaoxing.com/case.png?t=999", {
    wrong: true
  });

  const prepared = prepareBatchWorks(
    [{ documentTitle: "病理实验", questions: [qSlide1, qSlide2, qSlide1Dup] }],
    { deduplicate: true }
  );

  assert.equal(prepared.totalQuestions, 2);
  assert.equal(prepared.removedDuplicates, 1);
  assert.equal(prepared.works[0].questions[0].isMyAnswerWrong, true);
  assert.equal(prepared.works[0].questions[0].isMyAnswerCorrect, false);
});

test("extractNodeTables supports colspan, ignores nested table rows, and renders across DOCX/HTML/Markdown", async () => {
  const dom = new JSDOM(`<!doctype html><html><body>
    <div class="questionLi">
      <div class="mark_name">1. (单选题) 根据下表血气结果判断酸碱紊乱类型为（ ）
        <table>
          <thead><tr><th colspan="2">动脉血气分析</th></tr></thead>
          <tbody>
            <tr><td>pH</td><td>7.25<table><tr><td>嵌套噪音</td></tr></table></td></tr>
            <tr><td>PaCO<sub>2</sub></td><td>62 mmHg</td></tr>
          </tbody>
        </table>
      </div>
      <ul class="mark_letter"><li>A. 呼吸性酸中毒</li><li>B. 代谢性碱中毒</li></ul>
      <div class="mark_answer"><span class="rightAnswerContent">A</span></div>
    </div>
  </body></html>`);

  const tables = extractNodeTables(dom.window.document.querySelector(".mark_name"));
  assert.equal(tables.length, 1);
  assert.equal(tables[0].rows.length, 3);
  assert.equal(tables[0].rows[0].cells[0].colSpan, 2);
  assert.match(renderTableToHtml(tables[0]), /<th colspan="2">动脉血气分析<\/th>/);
  assert.match(renderTableToMarkdown(tables[0]), /\|\s*动脉血气分析\s*\|\s*\|/);

  const work = extractWork(dom.window.document);
  const cloze = convertQuestionToCloze(work.questions[0]);
  assert.equal(cloze.titleTables.length, 1);
  assert.equal(cloze.segments.some((s) => s.text?.includes("7.25")), false);

  const blob = await createDocumentBlob(work, { answerMode: "inline", clozeMode: true });
  const zip = await JSZip.loadAsync(Buffer.from(await blob.arrayBuffer()));
  const xml = await zip.file("word/document.xml").async("string");
  assert.match(xml, /w:gridSpan w:val="2"/);
  assert.match(xml, /呼吸性酸中毒/);

  const printHtml = buildExamPrintHtml(work, { answerMode: "inline", clozeMode: true });
  assert.match(printHtml, /<table class="q-table">/);
  assert.match(printHtml, /colspan="2"/);

  const md = formatWorkMarkdown(work, { answerMode: "inline", clozeMode: true });
  assert.match(md, /\| 动脉血气分析 \|/);
});

test("Cloze mode preserves options for wrong-book shared-option multi-sub answers", () => {
  const cloze = convertQuestionToCloze({
    number: 1,
    type: "共用选项题",
    title: "(1)-(3) 题共用备选答案",
    optionItems: [
      { label: "A", text: "不灌不流", fullText: "A. 不灌不流", images: [] },
      { label: "C", text: "少灌少流", fullText: "C. 少灌少流", images: [] }
    ],
    answer: "(1) A：不灌不流\n(2) C：少灌少流",
    answerCompact: "(1) A；(2) C"
  });
  assert.equal(cloze.keepOptions, true);
  assert.equal(cloze.optionItems.length, 2);
});
