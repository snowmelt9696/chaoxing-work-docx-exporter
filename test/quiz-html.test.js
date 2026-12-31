import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { extractWork } from "../src/content/extractor.js";
import { buildOfflineQuizHtml, buildQuizHtmlFilename } from "../src/content/quiz-html-export.js";
import { normalizeExportPrefs } from "../src/shared/export-config.js";

const SAMPLE_HTML = `<!doctype html><html><body>
  <div class="questionLi">
    <div class="mark_name">1. (单选题) 下列属于β受体阻断药且含&lt;/script&gt;安全测试的是（ ）
      <table><thead><tr><th>药物</th><th>作用</th></tr></thead><tbody><tr><td>普萘洛尔</td><td>β阻断</td></tr></tbody></table>
    </div>
    <ul class="mark_letter"><li>A. 普萘洛尔</li><li>B. 阿托品</li></ul>
    <div class="mark_answer"><span class="rightAnswerContent">A</span></div>
  </div>
  <div class="questionLi">
    <div class="mark_name">2. (多选题) 属于抗心律失常药物的有（ ）</div>
    <ul class="mark_letter"><li>A. 利多卡因</li><li>B. 普萘洛尔</li><li>C. 青霉素</li></ul>
    <div class="mark_answer"><span class="rightAnswerContent">AB</span></div>
  </div>
  <div class="questionLi">
    <div class="mark_name">3. (判断题) 吗啡可用于支气管哮喘急性发作。</div>
    <div class="mark_answer"><span class="rightAnswerContent">错</span></div>
  </div>
  <div class="questionLi">
    <div class="mark_name">4. (简答题) 简述首关消除的概念。</div>
    <div class="mark_answer"><span class="rightAnswerContent">口服药物经胃肠道吸收后首次通过肝脏被代谢灭活的现象。</span></div>
  </div>
</body></html>`;

test("buildOfflineQuizHtml generates XSS-safe interactive quiz page supporting single, multi, judge, text, and wrong-only filter", () => {
  const srcDom = new JSDOM(SAMPLE_HTML);
  const work = extractWork(srcDom.window.document);
  work.documentTitle = "药理学测试";

  const html = buildOfflineQuizHtml(work, { highlightKeywords: true });
  assert.match(html, /<\/script>\s*<script>/);
  assert.equal(html.includes("</script>安全测试"), false);
  assert.match(html, /\\u003c\/script>/i);
  assert.match(html, /\\u003ctable class=\\"q-table\\">/);
  assert.equal(buildQuizHtmlFilename("药理学", { wrongOnly: true, workCount: 5 }), "药理学-错题本(5份)-离线刷题.html");
  assert.equal(normalizeExportPrefs({ packMode: "quiz" }).packMode, "quiz");

  const runDom = new JSDOM(html, { runScripts: "dangerously", url: "https://localhost/quiz.html" });
  const doc = runDom.window.document;

  // 第 1 题（单选）：故意选错 B，应判错并记入错题
  assert.match(doc.querySelector(".q-stem").innerHTML, /<table class="q-table">/);
  doc.querySelector('.opt-btn[data-key="B"]').click();
  assert.match(doc.querySelector(".answer-head").textContent, /回答错误/);
  assert.match(doc.getElementById("btn-wrong").textContent, /错题\(1\)/);

  // 第 2 题（多选）：选 A + B 后点确认提交，应判对
  doc.getElementById("btn-next").click();
  doc.querySelector('.opt-btn[data-key="A"]').click();
  doc.querySelector('.opt-btn[data-key="B"]').click();
  doc.getElementById("btn-submit-multi").click();
  assert.match(doc.querySelector(".answer-head").textContent, /回答正确/);

  // 第 3 题（判断）：自动生成 对/错 按钮，选 错 应判对
  doc.getElementById("btn-next").click();
  doc.querySelector('.opt-btn[data-key="错"]').click();
  assert.match(doc.querySelector(".answer-head").textContent, /回答正确/);

  // 第 4 题（简答）：点查看答案并标为已掌握 -> 全部 4 题答完，应自动显示完卷结算卡片（75% 正确率）
  doc.getElementById("btn-next").click();
  doc.getElementById("btn-reveal").click();
  assert.match(doc.querySelector(".answer-box").textContent, /首关消除|首次通过肝脏/);
  doc.getElementById("btn-mark-ok").click();
  assert.match(doc.querySelector(".summary-card").textContent, /75%/);
  assert.match(doc.getElementById("btn-retry-wrong").textContent, /只刷本次错题（1 题）/);

  // 点击完卷结算卡片的「只刷本次错题」，应清空错题作答态以便直接重做第 1 题
  doc.getElementById("btn-retry-wrong").click();
  assert.equal(doc.getElementById("pos-info").textContent, "1 / 1");
  assert.equal(doc.querySelector('.opt-btn[data-key="A"]').disabled, false);

  // 重做第 1 题选对 A，再测试「重做本题」与答题卡「两次点击确认清零」
  doc.querySelector('.opt-btn[data-key="A"]').click();
  assert.equal(doc.getElementById("pos-info").textContent, "0 / 0");

  doc.getElementById("btn-wrong").click();
  doc.getElementById("btn-sheet").click();
  doc.querySelector(".sheet-grid").scrollTop = 180;
  doc.getElementById("btn-reset").click();
  assert.equal(doc.querySelector(".sheet-grid").scrollTop, 180, "clicking reset arm must preserve sheet scroll position");
  assert.match(doc.getElementById("btn-reset").textContent, /再次点击确认清零/);
  assert.match(doc.getElementById("stat-line").textContent, /已答 4/);
  doc.getElementById("btn-reset").click();
  assert.match(doc.getElementById("stat-line").textContent, /已答 0/);

  // 切到「背题模式」应直接显示正确答案
  doc.getElementById("btn-mode").click();
  assert.match(doc.getElementById("btn-mode").textContent, /背题中/);
  assert.match(doc.querySelector(".answer-box").textContent, /普萘洛尔/);
});

test("buildOfflineQuizHtml batch mode includes chapter selector and supports multiple works", () => {
  const mkWork = (title, stem) => ({
    documentTitle: title,
    questions: [
      {
        number: 1,
        type: "单选题",
        title: stem,
        titleImages: [],
        optionItems: [{ label: "A", text: "选项A", fullText: "A. 选项A", images: [] }, { label: "B", text: "选项B", fullText: "B. 选项B", images: [] }],
        options: ["A. 选项A", "B. 选项B"],
        answer: "A：选项A",
        answerCompact: "A"
      }
    ]
  });

  const html = buildOfflineQuizHtml([mkWork("第一章", "题干1"), mkWork("第二章", "题干2")], {
    docTitle: "药理学合集"
  });
  const runDom = new JSDOM(html, { runScripts: "dangerously", url: "https://localhost/batch-quiz.html" });
  const doc = runDom.window.document;
  const sel = doc.getElementById("sel-chapter");
  assert.ok(sel);
  assert.equal(sel.options.length, 3);
  sel.value = "第二章";
  sel.dispatchEvent(new runDom.window.Event("change"));
  assert.equal(doc.getElementById("pos-info").textContent, "1 / 1");
  assert.match(doc.querySelector(".q-stem").textContent, /题干2/);
});

test("offline quiz supports starring, resume last question, auto-next toggle, and atomic shared-context shuffle", () => {
  const shared = { id: "case-1", label: "【共用材料】", text: "某患者65岁突发胸痛", images: [] };
  const work = {
    documentTitle: "心内刷题",
    questions: [
      { number: 1, type: "单选题", title: "独立题1", titleImages: [], optionItems: [{ label: "A", text: "对", fullText: "A. 对", images: [] }, { label: "B", text: "错", fullText: "B. 错", images: [] }], options: ["A. 对", "B. 错"], answer: "A：对", answerCompact: "A" },
      { number: 2, type: "单选题", title: "病例小题1", sharedContext: shared, titleImages: [], optionItems: [{ label: "A", text: "心梗", fullText: "A. 心梗", images: [] }, { label: "B", text: "肺炎", fullText: "B. 肺炎", images: [] }], options: ["A. 心梗", "B. 肺炎"], answer: "A：心梗", answerCompact: "A" },
      { number: 3, type: "单选题", title: "病例小题2", sharedContext: shared, titleImages: [], optionItems: [{ label: "A", text: "阿司匹林", fullText: "A. 阿司匹林", images: [] }, { label: "B", text: "阿托品", fullText: "B. 阿托品", images: [] }], options: ["A. 阿司匹林", "B. 阿托品"], answer: "A：阿司匹林", answerCompact: "A" }
    ]
  };
  const html = buildOfflineQuizHtml(work);
  const dom1 = new JSDOM(html, { runScripts: "dangerously", url: "https://localhost/star-quiz.html" });
  const doc1 = dom1.window.document;

  // 收藏第 1 题并切到第 2 题
  doc1.getElementById("btn-star-one").click();
  assert.match(doc1.getElementById("btn-star-filter").textContent, /收藏\(1\)/);
  doc1.getElementById("btn-next").click();
  assert.equal(doc1.getElementById("pos-info").textContent, "2 / 3");

  // 打开答题卡切换「答对自动下题」并执行原子乱序，验证 2 道共用材料子题始终相邻
  doc1.getElementById("btn-sheet").click();
  doc1.getElementById("btn-autonext").click();
  assert.match(doc1.getElementById("btn-autonext").textContent, /开/);
  doc1.getElementById("btn-shuffle").click();
  const order = dom1.window.__CX_QUIZ_STATE__.store.order;
  const idxA = order.indexOf(1);
  const idxB = order.indexOf(2);
  assert.equal(Math.abs(idxA - idxB), 1, "shared-context sub-questions must stay contiguous after shuffle");

  // 仅看收藏题，应只显示收藏的那 1 题
  doc1.getElementById("btn-star-filter").click();
  assert.equal(doc1.getElementById("pos-info").textContent, "1 / 1");
  assert.match(doc1.querySelector(".q-stem").textContent, /独立题1/);

  // 模拟关闭后重新打开，验证自动续刷上次题号
  const savedKey = dom1.window.__CX_QUIZ_DATA__.storageKey;
  const savedRaw = dom1.window.localStorage.getItem(savedKey);
  const dom2 = new JSDOM(html, {
    runScripts: "dangerously",
    url: "https://localhost/star-quiz.html",
    beforeParse(win) {
      win.localStorage.setItem(savedKey, savedRaw);
    }
  });
  assert.equal(dom2.window.__CX_QUIZ_STATE__.store.autoNext, true);
  assert.equal(dom2.window.__CX_QUIZ_STATE__.store.starIds.q1, 1);
});
