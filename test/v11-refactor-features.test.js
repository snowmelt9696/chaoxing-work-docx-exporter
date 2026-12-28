import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { executeBatchExportFlow } from "../src/batch/batch-controller.js";
import { createRowElement } from "../src/batch/batch-ui.js";
import { extractWork } from "../src/content/extractor.js";
import { groupQuestionsByType } from "../src/content/question-filter.js";
import {
  buildBatchFilterOptions,
  countActiveBatchMore,
  countActiveSingleMore,
  isGenericWorkTitle
} from "../src/shared/export-config.js";

test("extractWork handles multiline active-exam options, semicolon multi-choice, judge symbols, and KaTeX dedup", () => {
  const dom = new JSDOM(`<!doctype html><html><body>
    <div class="questionLi">
      <h3 class="mark_name">1. <span class="colorShallow">(多选题)</span>
        <span class="qtContent">半衰期公式 <span class="katex"><span class="katex-mathml">t1/2=0.693/k</span><span class="katex-html">t₁/₂ = 0.693/k</span></span> 正确的是</span>
      </h3>
      <div class="stem_answer">
        <div class="answerBg"><span>A</span><div class="answer_p"><p>第一行内容</p><p>第二行补充</p></div></div>
        <div class="answerBg"><span>B</span><div class="answer_p"><p>独立于血药浓度</p></div></div>
        <div class="answerBg"><span>C</span><div class="answer_p"><p>仅适用于零级动力学</p></div></div>
      </div>
      <div class="mark_key"><span class="rightAnswerContent">A;B</span></div>
    </div>
    <div class="questionLi">
      <h3 class="mark_name">2. <span class="colorShallow">(判断题)</span>
        <span class="qtContent">首过消除明显降低口服生物利用度</span>
      </h3>
      <div class="mark_key"><span class="rightAnswerContent">✔</span></div>
    </div>
  </body></html>`);

  const work = extractWork(dom.window.document);
  assert.equal(work.questions.length, 2);
  assert.doesNotMatch(work.questions[0].title, /t1\/2=0\.693\/k/);
  assert.match(work.questions[0].title, /t₁\/₂ = 0\.693\/k/);
  assert.equal(work.questions[0].optionItems.length, 3);
  assert.match(work.questions[0].optionItems[0].text, /第一行内容\n第二行补充/);
  assert.equal(work.questions[0].answerCompact, "AB");
  assert.match(work.questions[0].answer, /AB（A\. 第一行内容/);
  assert.equal(work.questions[1].answer, "对");
  assert.equal(work.questions[1].answerCompact, "对");
});

test("extractWork splits A3/A4 composite cards with .sub_ques children and preserves shared clinical case", () => {
  const dom = new JSDOM(`<!doctype html><html><body>
    <div class="questionLi" data-questionid="a3-1">
      <div class="mark_name">10. (A3型题) 患者，男，68岁，反复咳嗽咳痰20年，气促5年，查体桶状胸。</div>
      <div class="sub_ques">
        <div class="mark_name">1. (单选题) 最可能的诊断是</div>
        <ul class="mark_letter"><li>A. COPD</li><li>B. 支气管哮喘</li></ul>
        <div class="mark_key"><span class="rightAnswerContent">A</span></div>
      </div>
      <div class="sub_ques">
        <div class="mark_name">2. (单选题) 首选检查是</div>
        <ul class="mark_letter"><li>A. 肺功能检查</li><li>B. 冠脉造影</li></ul>
        <div class="mark_key"><span class="rightAnswerContent">A</span></div>
      </div>
    </div>
  </body></html>`);

  const work = extractWork(dom.window.document);
  assert.equal(work.questions.length, 2);
  assert.match(work.questions[0].sharedContext.text, /桶状胸/);
  assert.equal(work.questions[0].sharedContext.id, work.questions[1].sharedContext.id);
  assert.equal(work.questions[0].title, "最可能的诊断是");
  assert.equal(work.questions[0].answer, "A：COPD");
  assert.equal(work.questions[1].title, "首选检查是");
  assert.equal(work.questions[1].answer, "A：肺功能检查");
});

test("shared config helpers, clickable batch row label, and pure-video chapter empty message work cleanly", async () => {
  assert.equal(isGenericWorkTitle("作业详情"), true);
  assert.equal(isGenericWorkTitle("药理学第1章"), false);
  assert.equal(countActiveBatchMore({ reverseOrder: true, typeScope: "objective", compactLayout: true, useFallback: true, answerMode: "none" }), 3);
  assert.equal(countActiveSingleMore({ compactLayout: true, clozeMode: true, shuffle: true }, 5), 3);
  assert.equal(countActiveSingleMore({ shuffle: true }, 1), 0);

  const opts = buildBatchFilterOptions({ wrongOnly: true, skipNoAnswer: true, useFallback: true, deduplicate: true });
  assert.deepEqual(opts, {
    reverseOrder: false,
    wrongOnly: true,
    skipNoAnswer: true,
    answerMode: "inline",
    useCorrectMyAnswerFallback: true,
    deduplicate: true,
    typeScope: "all",
    shuffle: false
  });

  const groups = groupQuestionsByType([{ type: "多选题" }, { type: "单选题" }, { type: "多选题" }]);
  assert.deepEqual(groups.map((g) => [g.type, g.items.length]), [["多选题", 2], ["单选题", 1]]);

  const dom = new JSDOM("<!doctype html><body></body>");
  globalThis.document = dom.window.document;
  let toggled = false;
  const row = createRowElement({
    item: { id: "1", title: "第一章", status: "已完成", exportable: true, isExpired: false },
    index: 0,
    isSelected: false,
    disabled: false,
    onToggle: (v) => { toggled = v; }
  });
  assert.equal(row.tagName, "LABEL");
  dom.window.document.body.append(row);
  row.querySelector(".row-title").click();
  assert.equal(toggled, true);

  let finalMsg = "";
  let finalErr = true;
  await executeBatchExportFlow({
    orderedSelected: [{ id: "ch-1", kind: "chapter", chapterId: "1", courseId: "2", clazzId: "3", title: "绪论" }],
    state: {
      running: false, abortController: null,
      workCache: new Map(), imageCache: new Map(), failedIds: new Set(), rowStatus: new Map()
    },
    htmlFetcher: async (url) => ({ finalUrl: url, html: "<html><body>video only</body></html>" }),
    formatDoneSummary: () => "ok",
    onRowStatus: () => {},
    onProgress: (text, _pct, isErr = false) => { finalMsg = text; finalErr = isErr; }
  });
  assert.match(finalMsg, /纯视频\/无测验/);
  assert.equal(finalErr, false);
});
