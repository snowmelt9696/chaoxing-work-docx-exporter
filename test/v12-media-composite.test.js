import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import JSZip from "jszip";
import { formatWorkMarkdown } from "../src/content/alt-export.js";
import { scaleImageForLayout } from "../src/content/docx-compact.js";
import { createDocumentBlob } from "../src/content/docx-export.js";
import { extractWork } from "../src/content/extractor.js";
import { buildExamPrintHtml } from "../src/content/print-export.js";

test("native tables render as Word docx.Table, Print HTML table, and GFM Markdown table without text duplication", async () => {
  const dom = new JSDOM(`<!doctype html><html><body>
    <div class="questionLi">
      <h3 class="mark_name">1. <span class="colorShallow">(单选题)</span>
        <span class="qtContent">某患者血气指标见下表：
          <table>
            <thead><tr><th>项目</th><th>PaCO<sub>2</sub></th><th>HCO<sub>3</sub><sup>-</sup></th></tr></thead>
            <tbody><tr><td>测得值</td><td>28mmHg</td><td>14mmol/L</td></tr></tbody>
          </table>
          最可能的诊断是（ ）
        </span>
      </h3>
      <ul class="mark_letter"><li>A. 代谢性酸中毒</li><li>B. 呼吸性酸中毒</li></ul>
      <div class="mark_key"><span class="rightAnswerContent">A</span></div>
    </div>
  </body></html>`);

  const work = extractWork(dom.window.document);
  assert.equal(work.questions.length, 1);
  const q = work.questions[0];
  assert.equal(q.titleTables.length, 1);
  assert.equal(q.titleTables[0].rows.length, 2);
  assert.equal(q.titleTables[0].rows[0].isHeader, true);
  assert.doesNotMatch(q.titleNoTables, /28mmHg/);
  assert.match(q.titleNoTables, /某患者血气指标见下表/);
  assert.match(q.titleNoTables, /最可能的诊断是/);

  const docxBlob = await createDocumentBlob(work, { answerMode: "inline" });
  const zip = await JSZip.loadAsync(await docxBlob.arrayBuffer());
  const xml = await zip.file("word/document.xml").async("string");
  assert.match(xml, /<w:tbl>/);
  assert.match(xml, /28mmHg/);
  assert.match(xml, /<w:tblHeader\/>/);

  const html = buildExamPrintHtml(work, { answerMode: "inline" });
  assert.match(html, /<table class="q-table"><tr><th>项目<\/th>/);
  assert.match(html, /<td>28mmHg<\/td>/);

  const md = formatWorkMarkdown(work, { answerMode: "inline" });
  assert.match(md, /\| 项目 \| PaCO2 \| HCO3- \|/);
  assert.match(md, /\| --- \| --- \| --- \|/);
  assert.match(md, /\| 测得值 \| 28mmHg \| 14mmol\/L \|/);
});

test("audio, video, and attachment nodes are preserved as clear media placeholders across formats", () => {
  const dom = new JSDOM(`<!doctype html><html><body>
    <div class="questionLi">
      <h3 class="mark_name">1. <span class="colorShallow">(单选题)</span>
        <span class="qtContent">请听以下录音判断杂音类型：
          <audio title="二尖瓣狭窄心音.mp3" src="/a.mp3"></audio>
          <iframe src="/ananas/modules/insertvideo/index.html" data='{"name":"心脏超声.mp4"}'></iframe>
          <div class="ans-attach-ct" title="心电图报告.pdf"></div>
        </span>
      </h3>
      <ul class="mark_letter"><li>A. 舒张期隆隆样杂音</li><li>B. 收缩期吹风样杂音</li></ul>
      <div class="mark_key"><span class="rightAnswerContent">A</span></div>
    </div>
  </body></html>`);

  const work = extractWork(dom.window.document);
  const title = work.questions[0].title;
  assert.match(title, /\[音频：二尖瓣狭窄心音\.mp3\]/);
  assert.match(title, /\[视频：心脏超声\.mp4\]/);
  assert.match(title, /\[附件：心电图报告\.pdf\]/);
});

test("composite reading/material cards expand sub-items with shared context tables and adaptive image scaling works", async () => {
  const dom = new JSDOM(`<!doctype html><html><body>
    <div class="questionLi" data-questionid="mat-1">
      <h3 class="mark_name">25. <span class="colorShallow">(材料分析题)</span>
        <span class="qtContent">患者女，42岁，心悸消瘦3月。
          <table><tr><th>指标</th><th>结果</th></tr><tr><td>TSH</td><td>0.01</td></tr></table>
        </span>
      </h3>
      <div class="reading_answer">
        <span class="read_title">(1) 最可能的诊断是</span>
        <ul class="mark_letter"><li>A. 甲亢</li><li>B. 甲减</li></ul>
        <div class="mark_key"><span class="rightAnswerContent">A</span><span class="stuAnswerContent">B</span></div>
      </div>
      <div class="reading_answer">
        <span class="read_title">(2) 首选治疗药物是</span>
        <ul class="mark_letter"><li>A. 甲巯咪唑</li><li>B. 左甲状腺素</li></ul>
        <div class="mark_key"><span class="rightAnswerContent">A</span><span class="stuAnswerContent">A</span></div>
      </div>
    </div>
    <div class="questionLi">
      <h3 class="mark_name">26. <span class="colorShallow">(排序题)</span>
        <span class="qtContent">请按休克发展分期先后排序</span>
      </h3>
      <ul class="mark_letter"><li>A. 微循环衰竭期</li><li>B. 微循环缺血期</li><li>C. 微循环淤血期</li></ul>
      <div class="mark_key"><span class="rightAnswerContent">B, C, A</span></div>
    </div>
  </body></html>`);

  const work = extractWork(dom.window.document);
  assert.equal(work.questions.length, 3);
  assert.equal(work.questions[0].title, "最可能的诊断是");
  assert.equal(work.questions[0].sharedContext.tables.length, 1);
  assert.equal(work.questions[0].isMyAnswerWrong, true);
  assert.equal(work.questions[1].title, "首选治疗药物是");
  assert.equal(work.questions[1].isMyAnswerWrong, false);
  assert.equal(work.questions[2].type, "排序题");
  assert.equal(work.questions[2].answerCompact, "BCA");

  // 自适应图片缩放：超长竖图与选项图片均按比例受控
  const tallCompact = scaleImageForLayout({ width: 200, height: 600 }, true, false);
  assert.ok(tallCompact.height <= 180 && tallCompact.width < 200);
  const optImg = scaleImageForLayout({ width: 500, height: 400 }, false, true);
  assert.ok(optImg.width <= 360 && optImg.height <= 240);

  const docxBlob = await createDocumentBlob(work, { answerMode: "inline" });
  const zip = await JSZip.loadAsync(await docxBlob.arrayBuffer());
  const xml = await zip.file("word/document.xml").async("string");
  assert.match(xml, /<w:tbl>/);
  assert.match(xml, /TSH/);
});
