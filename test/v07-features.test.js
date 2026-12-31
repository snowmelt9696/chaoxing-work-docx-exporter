import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import {
  buildAltExportFilename,
  formatBatchAnkiTsv,
  formatBatchMarkdown,
  formatWorkAnkiTsv,
  formatWorkMarkdown,
  formatWorkPlainText
} from "../src/content/alt-export.js";
import { fetchSingleWorkDetail } from "../src/batch/batch-fetcher.js";
import { prepareBatchWorks } from "../src/batch/batch-transform.js";
import { extractCourseName } from "../src/content/work-list-extractor.js";
import { renderBatchSheet, renderSingleSheet } from "../src/userscript/modal-render.js";

test("prepareBatchWorks deduplicates shuffled options, protects A3/A4 cases, and upgrades missing standard answers", () => {
  const works = [
    {
      documentTitle: "第一章",
      questions: [
        {
          number: 1,
          title: "阿托品的作用机制是",
          options: ["A. 阻断 M 受体", "B. 激动 M 受体"],
          optionItems: [
            { label: "A", text: "阻断 M 受体", fullText: "A. 阻断 M 受体" },
            { label: "B", text: "激动 M 受体", fullText: "B. 激动 M 受体" }
          ],
          answer: "",
          answerCompact: "",
          myAnswer: "A：阻断 M 受体",
          isMyAnswerWrong: false
        },
        {
          number: 2,
          sharedContext: { id: "c1", text: "患者男，30岁，有机磷中毒。" },
          title: "首选解毒药是",
          options: ["A. 阿托品", "B. 肾上腺素"],
          optionItems: [
            { label: "A", text: "阿托品", fullText: "A. 阿托品" },
            { label: "B", text: "肾上腺素", fullText: "B. 肾上腺素" }
          ],
          answer: "A：阿托品"
        }
      ]
    },
    {
      documentTitle: "期末综合",
      questions: [
        {
          number: 1,
          title: "阿托品的作用机制是",
          options: ["A. 激动 M 受体", "B. 阻断 M 受体"],
          optionItems: [
            { label: "A", text: "激动 M 受体", fullText: "A. 激动 M 受体" },
            { label: "B", text: "阻断 M 受体", fullText: "B. 阻断 M 受体" }
          ],
          answer: "B：阻断 M 受体",
          answerCompact: "B",
          isMyAnswerWrong: true
        },
        {
          number: 2,
          sharedContext: { id: "c2", text: "患者女，25岁，青霉素过敏性休克。" },
          title: "首选解毒药是",
          options: ["A. 阿托品", "B. 肾上腺素"],
          optionItems: [
            { label: "A", text: "阿托品", fullText: "A. 阿托品" },
            { label: "B", text: "肾上腺素", fullText: "B. 肾上腺素" }
          ],
          answer: "B：肾上腺素"
        }
      ]
    }
  ];

  const prepared = prepareBatchWorks(works, { deduplicate: true });
  assert.equal(prepared.removedDuplicates, 1);
  assert.equal(prepared.totalQuestions, 3);
  assert.equal(prepared.works[0].questions[0].answer, "B：阻断 M 受体");
  assert.equal(prepared.works[0].questions[0].isMyAnswerWrong, true);
  assert.equal(prepared.works[1].questions.length, 1);
});

test("fetchSingleWorkDetail reports clear login-expired message on Chaoxing passport redirect", async () => {
  const outcome = await fetchSingleWorkDetail(
    { id: "1", title: "测试作业", taskUrl: "https://mooc1.chaoxing.com/mooc2/work/task?workId=1" },
    {
      fetcher: async () => ({
        html: "<html><body>请登录</body></html>",
        finalUrl: "https://passport2.chaoxing.com/login?refer=..."
      }),
      parseHtml: (html) => new JSDOM(html).window.document
    }
  );
  assert.equal(outcome.ok, false);
  assert.match(outcome.error, /登录已过期/);
});

test("alt-export generates rich Markdown, Anki TSV with HTML tags, and clean plain text", () => {
  const sampleWork = {
    documentTitle: "药理学第1章",
    questions: [
      {
        number: 1,
        type: "单选题",
        sharedContext: { id: "s1", text: "患者血钙 Ca2+ 降低", runs: [{ text: "患者血钙 Ca" }, { text: "2+", superScript: true }, { text: " 降低" }] },
        title: "关于 Staphylococcus aureus 说法不正确的是",
        titleRuns: [
          { text: "关于 " },
          { text: "Staphylococcus aureus", italics: true },
          { text: " 说法" },
          { text: "不正确", underline: true },
          { text: "的是" }
        ],
        options: ["A. β1受体"],
        optionItems: [
          { label: "A", text: "β1受体", fullText: "A. β1受体", textRuns: [{ text: "β" }, { text: "1", subScript: true }, { text: "受体" }] }
        ],
        answer: "A：β1受体",
        answerRuns: [{ text: "A：β" }, { text: "1", subScript: true }, { text: "受体" }],
        answerCompact: "A",
        isMyAnswerWrong: true
      }
    ]
  };

  const md = formatWorkMarkdown(sampleWork, { answerMode: "inline" });
  assert.match(md, /# 药理学第1章/);
  assert.match(md, /Ca<sup>2\+<\/sup>/);
  assert.match(md, /\*Staphylococcus aureus\*/);
  assert.match(md, /<u>不正确<\/u>/);
  assert.match(md, /β<sub>1<\/sub>受体/);

  const batchMd = formatBatchMarkdown([sampleWork], "药理学2.0", { answerMode: "end" });
  assert.match(batchMd, /# 药理学2\.0/);
  assert.match(batchMd, /### 参考答案/);

  const anki = formatWorkAnkiTsv(sampleWork);
  assert.match(anki, /#separator:tab\n#html:true\n#tags column:3/);
  assert.match(anki, /<i>Staphylococcus aureus<\/i>/);
  assert.match(anki, /<u>不正确<\/u>/);
  assert.match(anki, /\tA：β<sub>1<\/sub>受体\t药理学第1章 单选题 错题/);

  const batchAnki = formatBatchAnkiTsv([sampleWork], "药理学");
  assert.match(batchAnki, /药理学::药理学第1章/);

  const plain = formatWorkPlainText(sampleWork, { answerMode: "inline" });
  assert.match(plain, /【共用材料】患者血钙 Ca2\+ 降低/);
  assert.match(plain, /正确答案：A：β1受体/);

  assert.equal(buildAltExportFilename("药理学", { kind: "anki", workCount: 5, wrongOnly: true }), "药理学-错题本(5份)-Anki记忆卡.txt");
  assert.equal(buildAltExportFilename("药理学", { kind: "markdown", answerMode: "inline" }), "药理学-含答案.md");
});

test("userscript UI renders 4 batch export modes, invert selection, and single-page quick buttons", () => {
  const dom = new JSDOM("<!doctype html><body><div id='sheet'></div></body>");
  globalThis.document = dom.window.document;
  const sheet = dom.window.document.getElementById("sheet");

  const clicked = [];
  renderSingleSheet({
    container: sheet,
    work: {
      documentTitle: "药理学测试",
      questions: [],
      stats: { total: 5, distinctTypes: ["单选题"], typeCounts: { 单选题: 5 }, withStandardAnswer: 5, withCorrectMyAnswerFallback: 0, wrongCount: 0, hasEncryptedFont: false }
    },
    state: { answerMode: "inline", useFallback: false, wrongOnly: false, running: false, statusText: "", statusIsError: false },
    handlers: {
      onClose() {}, onModeChange() {}, onFallbackChange() {}, onWrongOnlyChange() {}, onExport() {},
      onQuickExport(kind) { clicked.push(kind); }
    }
  });
  const quickBtns = [...sheet.querySelectorAll(".cx-quick-btn")];
  assert.equal(quickBtns.length, 5);
  quickBtns.forEach((b) => b.click());
  assert.deepEqual(clicked, ["quiz", "copy", "markdown", "anki", "print"]);

  let inverted = false;
  renderBatchSheet({
    container: sheet,
    state: {
      courseName: "药理学", listKind: "work", metaText: "共 1 页", packMode: "anki",
      answerMode: "inline", reverseOrder: false, deduplicate: false, wrongOnly: false,
      useFallback: false, searchQuery: "", running: false, selectedIds: new Set(["1"]),
      rowStatus: new Map(), failedIds: new Set(), workCache: new Map(),
      statusText: "", statusIsError: false, progress: 0
    },
    orderedItems: [{ id: "1", title: "第1章", status: "已完成", exportable: true }],
    handlers: {
      onClose() {}, onPackChange() {}, onModeChange() {}, onOrderChange() {},
      onDedupChange() {}, onWrongOnlyChange() {}, onFallbackChange() {},
      onSelectAll() {}, onClearAll() {}, onInvertSelection() { inverted = true; },
      onSearchChange() {}, onToggleItem() {}, onStart() {}, onRetryFailed() {}, onCancel() {}
    }
  });
  assert.equal(sheet.querySelector(".cx-seg").querySelectorAll("button").length, 6);
  const invertBtn = [...sheet.querySelectorAll(".cx-chip")].find((b) => b.textContent === "反选");
  assert.ok(invertBtn);
  invertBtn.click();
  assert.equal(inverted, true);

  // 重绘批量列表与单页弹窗时必须保留滚动条位置，严禁操作后弹回顶部
  sheet.scrollTop = 95;
  sheet.querySelector(".cx-list").scrollTop = 140;
  renderBatchSheet({
    container: sheet,
    state: {
      courseName: "药理学", listKind: "work", metaText: "共 1 页", packMode: "anki",
      answerMode: "inline", reverseOrder: false, deduplicate: false, wrongOnly: false,
      useFallback: false, searchQuery: "", running: false, selectedIds: new Set(["1"]),
      rowStatus: new Map(), failedIds: new Set(), workCache: new Map(),
      statusText: "", statusIsError: false, progress: 0
    },
    orderedItems: [{ id: "1", title: "第1章", status: "已完成", exportable: true }],
    handlers: {
      onClose() {}, onPackChange() {}, onModeChange() {}, onOrderChange() {},
      onDedupChange() {}, onWrongOnlyChange() {}, onFallbackChange() {},
      onSelectAll() {}, onClearAll() {}, onInvertSelection() {},
      onSearchChange() {}, onToggleItem() {}, onStart() {}, onRetryFailed() {}, onCancel() {}
    }
  });
  assert.equal(sheet.scrollTop, 95);
  assert.equal(sheet.querySelector(".cx-list").scrollTop, 140);
});

test("extractCourseName ignores generic iframe titles like 作业列表 so parent courseName hint takes over", () => {
  const iframeDoc = new JSDOM("<!doctype html><title>作业列表</title><body></body>").window.document;
  assert.equal(extractCourseName(iframeDoc), "");
  const shellDoc = new JSDOM('<!doctype html><dl class="classDl"><dd class="textHidden colorDeep" title="药理学2.0">药理学2.0</dd></dl>').window.document;
  assert.equal(extractCourseName(shellDoc), "药理学2.0");
});
