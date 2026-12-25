import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import JSZip from "jszip";
import { createDocumentBlob } from "../src/content/docx-export.js";
import { extractWork } from "../src/content/extractor.js";
import { renderBatchSheet, renderSingleSheet } from "../src/userscript/modal-render.js";

async function readDocxXml(blob) {
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  return zip.file("word/document.xml").async("string");
}

test("extractWork captures multi-blank fill-in answers from .mark_fill and multiple .rightAnswerContent", () => {
  const page = new JSDOM(`
    <div class="questionLi" data-questionid="1">
      <h3 class="mark_name">1. <span class="colorShallow">(填空题)</span><span class="qtContent"><p>交感神经兴奋时：</p><p>血压<input type="text">，心率<input type="text">。</p></span></h3>
      <div class="mark_answer">
        <div class="mark_key">
          <div class="mark_fill colorDeep">
            <i class="fontWeight">我的答案：</i>
            <dd>(1) 升高</dd>
            <dd>(2) 减慢</dd>
          </div>
          <div class="mark_fill colorGreen">
            <i class="fontWeight">正确答案：</i>
            <dd>(1) 升高</dd>
            <dd>(2) 加快</dd>
          </div>
        </div>
      </div>
    </div>
    <div class="questionLi" data-questionid="2">
      <h3 class="mark_name">2. <span class="colorShallow">(填空题)</span><span class="qtContent">血气分析关键指标为<input type="text">和<input type="text">。</span></h3>
      <div class="mark_key">
        <span class="rightAnswerContent">PaO<sub>2</sub></span>
        <span class="rightAnswerContent">PaCO<sub>2</sub></span>
      </div>
    </div>
  `);

  const work = extractWork(page.window.document);
  assert.equal(work.questions.length, 2);
  assert.equal(work.questions[0].title, "交感神经兴奋时：\n血压 ______ ，心率 ______ 。");
  assert.equal(work.questions[0].answer, "(1) 升高\n(2) 加快");
  assert.equal(work.questions[0].myAnswer, "(1) 升高\n(2) 减慢");
  assert.equal(work.questions[0].isMyAnswerWrong, true);

  assert.equal(work.questions[1].answer, "PaO2；PaCO2");
  assert.ok(work.questions[1].answerRuns?.some((r) => r.subScript && r.text === "2"));
});

test("extractWork and createDocumentBlob preserve italics, underline, and fill-in rich runs in Word XML", async () => {
  const page = new JSDOM(`
    <div class="questionLi" data-questionid="10">
      <h3 class="mark_name">1. <span class="colorShallow">(单选题)</span><span class="qtContent">下列关于 <i>Staphylococcus aureus</i> 的描述<u>不正确</u>的是</span></h3>
      <ul class="mark_letter">
        <li>A. 属于 <em >革兰阳性</em> 球菌</li>
        <li>B. 含 <span style="text-decoration: underline">凝固酶</span> 基因</li>
      </ul>
      <div class="mark_key">
        <span><i class="fontWeight">正确答案:</i><span class="rightAnswerContent">A</span></span>
      </div>
    </div>
    <div class="questionLi" data-questionid="11">
      <h3 class="mark_name">2. <span class="colorShallow">(简答题)</span><span class="qtContent">写出碳酸解离平衡产物。</span></h3>
      <div class="mark_key">
        <span class="rightAnswerContent">H<sup>+</sup> 与 HCO<sub>3</sub><sup>-</sup>（体外称 <i>in vitro</i>）</span>
      </div>
    </div>
  `);

  const work = extractWork(page.window.document);
  assert.ok(work.questions[0].titleRuns.some((r) => r.italics && r.text === "Staphylococcus aureus"));
  assert.ok(work.questions[0].titleRuns.some((r) => r.underline && r.text === "不正确"));
  assert.ok(work.questions[0].optionItems[0].textRuns.some((r) => r.italics && r.text === "革兰阳性"));
  assert.ok(work.questions[0].optionItems[1].textRuns.some((r) => r.underline && r.text === "凝固酶"));

  const inlineXml = await readDocxXml(await createDocumentBlob(work, { answerMode: "inline" }));
  assert.match(inlineXml, /<w:i\/>/);
  assert.match(inlineXml, /<w:u w:val="single"\/>/);
  assert.match(inlineXml, /<w:vertAlign w:val="superscript"\/>/);
  assert.match(inlineXml, /<w:vertAlign w:val="subscript"\/>/);

  const endXml = await readDocxXml(await createDocumentBlob(work, { answerMode: "end" }));
  assert.match(endXml, /in vitro/);
  assert.match(endXml, /<w:i\/>/);
});

test("userscript modal-render escapes titles safely, shows encrypted warning, and preserves search input focus", () => {
  const dom = new JSDOM("<!doctype html><body><div id='sheet'></div></body>");
  globalThis.document = dom.window.document;
  const sheet = dom.window.document.getElementById("sheet");

  renderSingleSheet({
    container: sheet,
    work: {
      documentTitle: "Ca2+ < 2.0 <img src=x onerror=alert(1)>",
      questions: [],
      stats: {
        total: 1,
        distinctTypes: ["单选题"],
        typeCounts: { 单选题: 1 },
        withStandardAnswer: 1,
        withCorrectMyAnswerFallback: 0,
        wrongCount: 0,
        hasEncryptedFont: true
      }
    },
    state: { answerMode: "inline", useFallback: false, wrongOnly: false, running: false, statusText: "", statusIsError: false },
    handlers: { onClose() {}, onModeChange() {}, onFallbackChange() {}, onWrongOnlyChange() {}, onExport() {} }
  });

  assert.equal(sheet.querySelector("img"), null);
  assert.equal(sheet.querySelector(".cx-title").textContent, "Ca2+ < 2.0 <img src=x onerror=alert(1)>");
  assert.ok(sheet.querySelector(".cx-warn"));

  const items = [
    { id: "1", title: "第一章 药理学绪论", status: "已完成", exportable: true },
    { id: "2", title: "第二章 传出神经系统", status: "已完成", exportable: true }
  ];
  const state = {
    courseName: "药理学 <2.0>",
    listKind: "work",
    metaText: "共 1 页 / 2 份",
    packMode: "merged",
    answerMode: "inline",
    reverseOrder: false,
    deduplicate: false,
    wrongOnly: false,
    useFallback: false,
    searchQuery: "",
    running: false,
    selectedIds: new Set(["1", "2"]),
    rowStatus: new Map(),
    failedIds: new Set(),
    workCache: new Map(),
    statusText: "",
    statusIsError: false,
    progress: 0
  };
  const noopHandlers = {
    onClose() {}, onPackChange() {}, onModeChange() {}, onOrderChange() {},
    onDedupChange() {}, onWrongOnlyChange() {}, onFallbackChange() {},
    onSelectAll() {}, onClearAll() {}, onSearchChange() {}, onToggleItem() {},
    onStart() {}, onRetryFailed() {}, onCancel() {}
  };

  renderBatchSheet({ container: sheet, state, orderedItems: items, handlers: noopHandlers });
  const searchEl = sheet.querySelector(".cx-search");
  assert.ok(searchEl);
  assert.equal(sheet.querySelectorAll(".cx-row").length, 2);

  state.searchQuery = "传出神经";
  renderBatchSheet({ container: sheet, state, orderedItems: items, handlers: noopHandlers });
  assert.equal(sheet.querySelector(".cx-search"), searchEl);
  assert.equal(sheet.querySelectorAll(".cx-row").length, 1);
  assert.match(sheet.querySelector(".cx-row-title").textContent, /传出神经/);
});
