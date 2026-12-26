import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { buildAltExportFilename } from "../src/content/alt-export.js";
import { buildExportFilename } from "../src/content/docx-export.js";
import { extractWork } from "../src/content/extractor.js";
import { buildExamPrintHtml } from "../src/content/print-export.js";
import { filterAndOrderQuestions } from "../src/content/question-filter.js";
import { prepareBatchWorks } from "../src/batch/batch-transform.js";
import { renderSingleSheet } from "../src/userscript/modal-render.js";

test("filterAndOrderQuestions supports typeScope, allowedTypes, and atomic A3/A4-preserving shuffle", () => {
  const shared = { id: "case-1", text: "共用病例题干" };
  const questions = [
    { number: 1, type: "单选题", sharedContext: shared, title: "病例小题1" },
    { number: 2, type: "单选题", sharedContext: shared, title: "病例小题2" },
    { number: 3, type: "判断题", title: "判断独立题" },
    { number: 4, type: "简答题", title: "主观简答题" }
  ];

  const objective = filterAndOrderQuestions(questions, { typeScope: "objective" });
  assert.equal(objective.length, 3);
  assert.ok(objective.every((q) => q.type !== "简答题"));

  const subjective = filterAndOrderQuestions(questions, { typeScope: "subjective" });
  assert.equal(subjective.length, 1);
  assert.equal(subjective[0].title, "主观简答题");

  const bySet = filterAndOrderQuestions(questions, { allowedTypes: new Set(["判断题"]) });
  assert.equal(bySet.length, 1);
  assert.equal(bySet[0].title, "判断独立题");

  // 确定性乱序：验证病例小题 1 与 2 始终相邻不被拆散
  const shuffled = filterAndOrderQuestions(questions, { shuffle: true, rng: () => 0 });
  assert.equal(shuffled.length, 4);
  const idx1 = shuffled.findIndex((q) => q.title === "病例小题1");
  const idx2 = shuffled.findIndex((q) => q.title === "病例小题2");
  assert.equal(idx2, idx1 + 1);
  assert.notEqual(idx1, 0);
});

test("prepareBatchWorks applies typeScope and shuffle cleanly across works", () => {
  const works = [
    {
      documentTitle: "综合章节",
      questions: [
        { number: 1, type: "单选题", title: "Q1" },
        { number: 2, type: "简答题", title: "Q2" },
        { number: 3, type: "多选题", title: "Q3" }
      ]
    }
  ];
  const res = prepareBatchWorks(works, { typeScope: "objective", shuffle: true, rng: () => 0 });
  assert.equal(res.totalQuestions, 2);
  assert.deepEqual(
    res.works[0].questions.map((q) => q.title),
    ["Q3", "Q1"]
  );
  assert.equal(buildExportFilename(works[0], "inline", { shuffle: true }), "综合章节-乱序模拟-含答案.docx");
  assert.equal(
    buildAltExportFilename("药理学", { kind: "markdown", shuffle: true, wrongOnly: true }),
    "药理学-错题本-乱序模拟-含答案.md"
  );
});

test("buildExamPrintHtml generates A4 print exam sheet with rich text, inline bars, and 5-col end answer grid", () => {
  const work = {
    documentTitle: "药理学模拟卷",
    questions: [
      {
        number: 1,
        type: "单选题",
        sharedContext: { id: "sc1", text: "患者血钙 Ca2+ 降低", runs: [{ text: "患者血钙 Ca" }, { text: "2+", superScript: true }, { text: " 降低" }] },
        title: "关于 in vitro 说法正确的是",
        titleRuns: [{ text: "关于 " }, { text: "in vitro", italics: true }, { text: " 说法正确的是" }],
        optionItems: [{ label: "A", text: "正确选项" }],
        answer: "A：正确选项",
        answerCompact: "A"
      }
    ]
  };

  const inlineHtml = buildExamPrintHtml(work, { answerMode: "inline" });
  assert.match(inlineHtml, /@page \{ size: A4;/);
  assert.match(inlineHtml, /【共用材料】/);
  assert.match(inlineHtml, /<sup>2\+<\/sup>/);
  assert.match(inlineHtml, /<i>in vitro<\/i>/);
  assert.match(inlineHtml, /正确答案：/);

  const batchEndHtml = buildExamPrintHtml([work], { answerMode: "end", docTitle: "药理学合集" });
  assert.match(batchEndHtml, /<section class="end-section">/);
  assert.match(batchEndHtml, /<table class="ans-grid">/);
  assert.match(batchEndHtml, /药理学模拟卷/);
});

test("extractWork supports Chaoxing chapter quiz (.TiMu, .Cy_TItle_p, .Zy_ulBottom, .Py_answer .cuo/.dui)", () => {
  const page = new JSDOM(`
    <div class="ZyBottom">
      <div class="TiMu" data="901">
        <div class="Cy_TItle_p">1. 【单选题】章节测验测试题</div>
        <ul class="Zy_ulBottom">
          <li>A. 选项甲</li>
          <li>B. 选项乙</li>
        </ul>
        <div class="Py_answer">
          <span>我的答案：B</span>
          <span>正确答案：A</span>
          <i class="fr cuo"></i>
        </div>
      </div>
    </div>
  `);
  const work = extractWork(page.window.document);
  assert.equal(work.questions.length, 1);
  assert.equal(work.questions[0].title, "章节测验测试题");
  assert.equal(work.questions[0].answer, "A：选项甲");
  assert.equal(work.questions[0].isMyAnswerWrong, true);
  assert.equal(work.questions[0].isMyAnswerCorrect, false);
});

test("userscript single sheet renders type filter chips and shuffle checkbox for multi-type works", () => {
  const dom = new JSDOM("<!doctype html><body><div id='sheet'></div></body>");
  globalThis.document = dom.window.document;
  const sheet = dom.window.document.getElementById("sheet");
  const toggled = [];
  let shuffled = false;

  renderSingleSheet({
    container: sheet,
    work: {
      documentTitle: "混合题型作业",
      questions: [{}, {}],
      stats: {
        total: 2,
        distinctTypes: ["单选题", "简答题"],
        typeCounts: { 单选题: 1, 简答题: 1 },
        withStandardAnswer: 2,
        withCorrectMyAnswerFallback: 0,
        wrongCount: 0,
        hasEncryptedFont: false
      }
    },
    state: {
      answerMode: "inline",
      useFallback: false,
      wrongOnly: false,
      shuffle: false,
      selectedTypes: new Set(["单选题", "简答题"]),
      running: false,
      statusText: "",
      statusIsError: false
    },
    handlers: {
      onClose() {}, onModeChange() {}, onFallbackChange() {}, onWrongOnlyChange() {},
      onShuffleChange(v) { shuffled = v; },
      onToggleType(t) { toggled.push(t); },
      onExport() {}, onQuickExport() {}
    }
  });

  const chips = [...sheet.querySelectorAll(".cx-type-chip")];
  assert.equal(chips.length, 2);
  chips[1].click();
  assert.deepEqual(toggled, ["简答题"]);

  const shuffleLabel = [...sheet.querySelectorAll("label")].find((l) => /乱序/.test(l.textContent));
  const cb = shuffleLabel?.querySelector('input[type="checkbox"]');
  assert.ok(cb);
  cb.checked = true;
  cb.dispatchEvent(new dom.window.Event("change"));
  assert.equal(shuffled, true);
});
