import assert from "node:assert/strict";
import test from "node:test";
import JSZip from "jszip";
import { buildMergedFilename, buildBatchZipFilename } from "../src/batch/batch-docx.js";
import {
  buildAltExportFilename,
  formatWorkAnkiTsv,
  formatWorkMarkdown,
  formatWorkPlainText
} from "../src/content/alt-export.js";
import { convertQuestionToCloze } from "../src/content/cloze-transform.js";
import { buildExportFilename, createDocumentBlob } from "../src/content/docx-export.js";
import { buildExamPrintHtml } from "../src/content/print-export.js";

const SAMPLE_WORK = {
  documentTitle: "药理学自测",
  questions: [
    {
      number: 1,
      type: "单选题",
      title: "治疗急性青光眼首选的药物是（ ）",
      optionItems: [
        { label: "A", text: "阿托品" },
        { label: "B", text: "毛果芸香碱" },
        { label: "C", text: "去甲肾上腺素" }
      ],
      answer: "B：毛果芸香碱",
      answerCompact: "B",
      isMyAnswerWrong: true
    },
    {
      number: 2,
      type: "单选题",
      title: "下列不属于阿托品临床应用的是（ ）",
      optionItems: [
        { label: "A", text: "有机磷中毒解救" },
        { label: "B", text: "缓慢型心律失常" },
        { label: "C", text: "急性闭角型青光眼" }
      ],
      answer: "C：急性闭角型青光眼",
      answerCompact: "C"
    },
    {
      number: 3,
      type: "单选题",
      title: "地西泮的药理作用包括（ ）",
      optionItems: [
        { label: "A", text: "抗焦虑" },
        { label: "B", text: "镇静催眠" },
        { label: "C", text: "抗惊厥" },
        { label: "D", text: "以上都是" }
      ],
      answer: "D：以上都是",
      answerCompact: "D"
    },
    {
      number: 4,
      type: "填空题",
      title: "心脏β1受体激动可产生正性___和正性___作用。",
      optionItems: [],
      answer: "变力；变时",
      answerCompact: "变力；变时"
    },
    {
      number: 5,
      type: "判断题",
      title: "毛果芸香碱可直接激动M受体。",
      optionItems: [],
      answer: "对",
      answerCompact: "对"
    },
    {
      number: 6,
      type: "单选题",
      title: "以下无标准答案示例（ ）",
      optionItems: [
        { label: "A", text: "选项甲" },
        { label: "B", text: "选项乙" }
      ],
      answer: "",
      answerCompact: ""
    }
  ]
};

test("convertQuestionToCloze handles choice, negative, meta-option expansion, multi-blank, judge, and unanswered", () => {
  const q1 = convertQuestionToCloze(SAMPLE_WORK.questions[0], { highlightKeywords: true });
  assert.equal(q1.hasAnswer, true);
  assert.equal(q1.isNegative, false);
  assert.equal(q1.answerCompact, "毛果芸香碱");
  assert.ok(q1.segments.some((s) => s.kind === "cloze" && s.text === "毛果芸香碱"));
  assert.ok(q1.segments[0].runs.some((r) => r.highlight && r.text === "首选"));

  const q2 = convertQuestionToCloze(SAMPLE_WORK.questions[1]);
  assert.equal(q2.isNegative, true);
  assert.equal(q2.answerCompact, "急性闭角型青光眼");

  const q3 = convertQuestionToCloze(SAMPLE_WORK.questions[2]);
  assert.equal(q3.answerCompact, "抗焦虑；镇静催眠；抗惊厥");
  assert.match(q3.note, /以上都是/);

  const q4 = convertQuestionToCloze(SAMPLE_WORK.questions[3]);
  const clozes = q4.segments.filter((s) => s.kind === "cloze");
  assert.equal(clozes.length, 2);
  assert.equal(clozes[0].text, "变力");
  assert.equal(clozes[1].text, "变时");

  const q5 = convertQuestionToCloze(SAMPLE_WORK.questions[4]);
  assert.equal(q5.answerCompact, "对");
  assert.ok(q5.segments.some((s) => s.kind === "cloze" && s.text.includes("正确")));

  const q6 = convertQuestionToCloze(SAMPLE_WORK.questions[5]);
  assert.equal(q6.hasAnswer, false);
  assert.equal(q6.keepOptions, true);
  assert.equal(q6.optionItems.length, 2);
});

test("convertQuestionToCloze expands A和B and 以上都不是 meta-options", () => {
  const pairQ = {
    number: 1,
    type: "单选题",
    title: "具有缩瞳作用的药物是（ ）",
    optionItems: [
      { label: "A", text: "毛果芸香碱" },
      { label: "B", text: "毒扁豆碱" },
      { label: "C", text: "阿托品" },
      { label: "D", text: "A和B" }
    ],
    answer: "D：A和B",
    answerCompact: "D"
  };
  const pairCloze = convertQuestionToCloze(pairQ);
  assert.equal(pairCloze.answerCompact, "毛果芸香碱；毒扁豆碱");

  const noneQ = {
    ...pairQ,
    optionItems: [
      { label: "A", text: "阿托品" },
      { label: "B", text: "东莨菪碱" },
      { label: "C", text: "以上都不是" }
    ],
    answer: "C：以上都不是",
    answerCompact: "C"
  };
  const noneCloze = convertQuestionToCloze(noneQ);
  assert.equal(noneCloze.answerCompact, "以上均非");
  assert.equal(noneCloze.isNegative, true);
  assert.match(noneCloze.note, /阿托品/);
});

test("cloze DOCX, Print HTML, Markdown, PlainText, Anki Cloze, and filenames work cleanly", async () => {
  assert.match(buildExportFilename(SAMPLE_WORK, "inline", { clozeMode: true }), /-挖空速背-含答案\.docx$/);
  assert.match(buildMergedFilename("药理学", 3, "end", { clozeMode: true }), /-挖空速背\(3份\)-文末答案\.docx$/);
  assert.match(buildBatchZipFilename("药理学", 3, "none", { clozeMode: true }), /-挖空速背\(3份\)-无答案\.zip$/);
  assert.match(buildAltExportFilename("药理学", { kind: "anki", clozeMode: true }), /-挖空-Anki记忆卡\.txt$/);

  const blob = await createDocumentBlob(SAMPLE_WORK, {
    answerMode: "inline",
    clozeMode: true,
    highlightKeywords: true,
    compactLayout: true
  });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file("word/document.xml").async("string");
  assert.match(xml, /毛果芸香碱/);
  assert.match(xml, /\[排除\]/);
  assert.match(xml, /抗焦虑；镇静催眠；抗惊厥/);
  assert.doesNotMatch(xml, /<w:keepLines/);
  assert.doesNotMatch(xml, /<w:keepNext/);

  const endBlob = await createDocumentBlob(SAMPLE_WORK, { answerMode: "end", clozeMode: true });
  const endZip = await JSZip.loadAsync(await endBlob.arrayBuffer());
  const endXml = await endZip.file("word/document.xml").async("string");
  assert.match(endXml, /参考答案/);
  assert.match(endXml, /毛果芸香碱/);

  const printHtml = buildExamPrintHtml(SAMPLE_WORK, { answerMode: "inline", clozeMode: true });
  assert.match(printHtml, /clz-in/);
  assert.match(printHtml, /clz-neg/);

  const md = formatWorkMarkdown(SAMPLE_WORK, { answerMode: "inline", clozeMode: true });
  assert.match(md, /\*\*【毛果芸香碱】\*\*/);
  assert.match(md, /`\[排除\]`/);

  const plain = formatWorkPlainText(SAMPLE_WORK, { answerMode: "none", clozeMode: true });
  assert.match(plain, /______/);
  assert.doesNotMatch(plain, /【毛果芸香碱】/);

  const anki = formatWorkAnkiTsv(SAMPLE_WORK, { clozeMode: true });
  assert.match(anki, /\{\{c1::毛果芸香碱\}\}/);
  assert.match(anki, /\{\{c1::变力\}\}.*\{\{c2::变时\}\}/);
  assert.match(anki, /Cloze/);
});
