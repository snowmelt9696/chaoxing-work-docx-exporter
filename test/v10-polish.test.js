import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import JSZip from "jszip";
import { createMergedDocumentBlob } from "../src/batch/batch-docx.js";
import { prepareBatchWorks } from "../src/batch/batch-transform.js";
import { fetchSingleChapterDetail } from "../src/batch/chapter-fetcher.js";
import { extractWork } from "../src/content/extractor.js";
import { buildExamPrintHtml } from "../src/content/print-export.js";
import { extractPageContext, mergeFrameContexts } from "../src/content/work-list-extractor.js";
import { countSingleFilteredQuestions } from "../src/shared/single-export-runner.js";
import { detectDeepPageContext } from "../src/userscript/frame-detect.js";
import { renderBatchSheet, renderSingleSheet } from "../src/userscript/modal-render.js";

test("exam overview page (/exam/test/look) is detected for auto-follow in popup and userscript", () => {
  const url = "https://mooc1.chaoxing.com/exam-ans/exam/test/look?courseId=215536353&examId=11786727&examAnswerId=173096969&cpi=415283047&openc=abc";
  const dom = new JSDOM(`<!doctype html><html><head><title>第3次阶段考 - 学习通</title></head><body>
    <h2 class="mark_title">第3次阶段考（心肝肺肾）</h2>
    <a class="btnBlue" href="/exam-ans/mycourse/transfer?refer=%2Fexam-ans%2Fexam%2Ftest%2FreVersionPaperMarkContentNew%3Fid%3D173096969">查看试卷详情</a>
  </body></html>`, { url });

  const ctx = extractPageContext(dom.window.document);
  assert.equal(ctx.kind, "exam-overview");
  assert.equal(ctx.examOverview.title, "第3次阶段考（心肝肺肾）");
  assert.ok(ctx.examOverview.followupUrls.length >= 1);

  const merged = mergeFrameContexts([{ frameId: 0, result: ctx }]);
  assert.equal(merged.mode, "exam-overview");
  assert.equal(merged.examOverview.title, "第3次阶段考（心肝肺肾）");

  const deep = detectDeepPageContext(dom.window.document);
  assert.equal(deep.kind, "exam-overview");
  assert.equal(deep.examOverview.title, "第3次阶段考（心肝肺肾）");
});

test("extractWork separates HTML table cells cleanly and preserves inline CSS super/subscripts", () => {
  const dom = new JSDOM(`<!doctype html><html><body>
    <div class="questionLi">
      <h3 class="mark_name">1. <span class="colorShallow">(单选题)</span>
        <span class="qtContent">患者血气分析结果如下：
          <table><tr><th>pH</th><th>PaCO<span style="vertical-align: sub">2</span></th><th>Ca<span style="vertical-align: super">2+</span></th></tr>
          <tr><td>7.32</td><td>30mmHg</td><td>2.1mmol/L</td></tr></table>
        </span>
      </h3>
      <ul class="mark_letter"><li>A. 代谢性酸中毒</li><li>B. 呼吸性酸中毒</li></ul>
      <div class="mark_key"><span class="rightAnswerContent">A</span></div>
    </div>
  </body></html>`);

  const work = extractWork(dom.window.document);
  assert.equal(work.questions.length, 1);
  const q = work.questions[0];
  assert.match(q.title, /pH \| PaCO2 \| Ca2\+/);
  assert.match(q.title, /7\.32 \| 30mmHg \| 2\.1mmol\/L/);
  assert.ok(q.titleRuns?.some((r) => r.subScript && r.text === "2"));
  assert.ok(q.titleRuns?.some((r) => r.superScript && r.text === "2+"));
});

test("prepareBatchWorks deduplicates shuffled-option B1 shared-option questions across exams", () => {
  const b1A = {
    type: "B1型题",
    title: "休克微循环衰竭期微循环灌流特点是",
    sharedContext: { id: "g1", label: "【共用备选答案】", text: "A. 不灌不流\nB. 少灌少流" },
    options: [],
    optionItems: [],
    sharedOptionItems: [
      { label: "A", text: "不灌不流", fullText: "A. 不灌不流" },
      { label: "B", text: "少灌少流", fullText: "B. 少灌少流" }
    ],
    answer: "",
    answerCompact: ""
  };
  const b1B = {
    ...b1A,
    sharedContext: { id: "g2", label: "【共用备选答案】", text: "A. 少灌少流\nB. 不灌不流" },
    sharedOptionItems: [
      { label: "A", text: "少灌少流", fullText: "A. 少灌少流" },
      { label: "B", text: "不灌不流", fullText: "B. 不灌不流" }
    ],
    answer: "B：不灌不流",
    answerCompact: "B"
  };

  const res = prepareBatchWorks(
    [{ documentTitle: "测验1", questions: [b1A] }, { documentTitle: "测验2", questions: [b1B] }],
    { deduplicate: true }
  );
  assert.equal(res.totalQuestions, 1);
  assert.equal(res.removedDuplicates, 1);
  assert.equal(res.works[0].questions[0].answer, "B：不灌不流");
});

test("Print HTML renders type section headings and DOCX merged booklet renders header + bold B1 labels", async () => {
  const work1 = {
    documentTitle: "阶段考一",
    questions: [
      { type: "多选题", title: "多选题1", optionItems: [{ label: "A", text: "甲" }], answer: "A：甲", answerCompact: "A" },
      { type: "单选题", title: "单选题1", optionItems: [{ label: "A", text: "乙" }], answer: "A：乙", answerCompact: "A" }
    ]
  };
  const work2 = {
    documentTitle: "阶段考二",
    questions: [
      {
        type: "B1型题",
        title: "动脉血氧分压",
        sharedContext: {
          id: "b1",
          label: "【共用备选答案】",
          text: "A. 取决于CO2max",
          runs: [{ text: "A. ", accentBold: true }, { text: "取决于CO2max" }]
        },
        optionItems: [],
        answer: "A：取决于CO2max",
        answerCompact: "A"
      }
    ]
  };

  const printHtml = buildExamPrintHtml(work1, { answerMode: "end" });
  assert.match(printHtml, /<h2 class="section">一、多选题<\/h2>/);
  assert.match(printHtml, /<h2 class="section">二、单选题<\/h2>/);
  assert.match(printHtml, /break-inside: avoid/);

  const blob = await createMergedDocumentBlob([work1, work2], { courseName: "病理生理学" });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file("word/document.xml").async("string");
  assert.match(xml, /病理生理学 · 题库合集/);
  assert.match(xml, /共 2 份 · 共 3 题/);
  assert.match(xml, /【共用备选答案】/);
});

test("fetchSingleChapterDetail probes multi-tab cards concurrently and UI shows live filtered counts", async () => {
  const fetchedTabs = [];
  const res = await fetchSingleChapterDetail(
    { chapterId: "100", courseId: "200", clazzId: "300", title: "第一章", origin: "https://mooc1.chaoxing.com" },
    {
      parseHtml: (html, url) => new JSDOM(html, { url }).window.document,
      fetchRetry: async (url) => {
        if (url.includes("studentstudyAjax")) {
          return { finalUrl: url, html: '<input id="cardcount" value="2">' };
        }
        if (url.includes("/knowledge/cards")) {
          const num = new URL(url).searchParams.get("num");
          fetchedTabs.push(num);
          if (num === "1") {
            return {
              finalUrl: url,
              html: '<script>mArg = {"defaults":{"courseid":"200","clazzId":"300","knowledgeid":"100"},"attachments":[{"type":"workid","jobid":"j1","enc":"e1","property":{"workid":"w1"}}]};</script>'
            };
          }
          return { finalUrl: url, html: "<p>video only</p>" };
        }
        return {
          finalUrl: url,
          html: '<div class="TiMu"><div class="Zy_TItle"><div class="qtContent"><span class="newZy_TItle">【单选题】</span><p>测试题</p></div></div><ul class="Zy_ulTop"><li>A、选项一</li></ul><div class="correctAnswer"><div class="answerCon">A</div></div></div>'
        };
      }
    }
  );
  assert.equal(res.ok, true);
  assert.deepEqual(fetchedTabs.sort(), ["0", "1"]);
  assert.equal(res.work.questions.length, 1);

  const sampleWork = {
    documentTitle: "自测",
    questions: [
      { type: "单选题", title: "题1", answer: "A", isMyAnswerWrong: true },
      { type: "单选题", title: "题2", answer: "", isMyAnswerWrong: false }
    ],
    stats: { total: 2, distinctTypes: ["单选题"], typeCounts: { 单选题: 2 }, withStandardAnswer: 1, withCorrectMyAnswerFallback: 0, wrongCount: 1, hasEncryptedFont: false }
  };
  assert.equal(countSingleFilteredQuestions(sampleWork, { skipNoAnswer: true, answerMode: "inline" }), 1);

  const dom = new JSDOM("<!doctype html><body><div id='sheet'></div></body>");
  globalThis.document = dom.window.document;
  const sheet = dom.window.document.getElementById("sheet");
  renderSingleSheet({
    container: sheet,
    work: sampleWork,
    state: { answerMode: "inline", skipNoAnswer: true, wrongOnly: false, running: false, statusText: "", statusIsError: false },
    handlers: { onClose() {}, onModeChange() {}, onExport() {} }
  });
  assert.match(sheet.querySelector(".cx-btn").textContent, /导出 DOCX（1 题）/);

  const workCache = new Map([["id1", sampleWork]]);
  renderBatchSheet({
    container: sheet,
    orderedItems: [{ id: "id1", title: "自测", status: "已完成", exportable: true }],
    state: {
      courseName: "课程", listKind: "work", metaText: "共 1 页", packMode: "merged",
      answerMode: "inline", reverseOrder: false, deduplicate: false, wrongOnly: false,
      skipNoAnswer: true, useFallback: false, searchQuery: "", running: false,
      selectedIds: new Set(["id1"]), rowStatus: new Map(), failedIds: new Set(), workCache,
      statusText: "", statusIsError: false, progress: 0
    },
    handlers: { onClose() {}, onPackChange() {}, onModeChange() {}, onOrderChange() {}, onStart() {} }
  });
  assert.match(sheet.querySelector(".cx-btn").textContent, /立即导出（1 份 · 1 题）/);
});
