import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { runBatchFetch } from "../src/batch/batch-fetcher.js";
import { fetchSingleChapterDetail } from "../src/batch/chapter-fetcher.js";
import { formatWorkAnkiTsv } from "../src/content/alt-export.js";
import { buildEndAnswerSection, resolveQuestionAnswer } from "../src/content/docx-answers.js";
import { extractWork } from "../src/content/extractor.js";
import { groupQuestionsByType, isObjectiveType } from "../src/content/question-filter.js";

test("runBatchFetch circuit-breaks immediately on login expiry instead of hammering remaining items", async () => {
  const items = Array.from({ length: 6 }, (_, i) => ({
    id: `w${i + 1}`,
    title: `作业${i + 1}`,
    taskUrl: `https://mooc1.chaoxing.com/work/${i + 1}`
  }));

  let networkHits = 0;
  const results = await runBatchFetch(items, {
    concurrency: 1,
    delayMs: 0,
    maxRetries: 0,
    parseHtml: (html) => new JSDOM(html).window.document,
    fetcher: async (url) => {
      networkHits += 1;
      if (url.endsWith("/2")) {
        return { html: "<html><title>用户登录</title></html>", finalUrl: "https://passport2.chaoxing.com/login" };
      }
      return {
        html: `<div class="questionLi"><div class="mark_name">1. (单选题) 题目</div><div class="mark_answer"><span class="rightAnswerContent">A</span></div></div>`,
        finalUrl: url
      };
    }
  });

  assert.equal(networkHits, 2, "must stop fetching remaining items after login expiry");
  assert.equal(results.length, 6);
  assert.equal(results[0].ok, true);
  assert.equal(results[1].ok, false);
  assert.match(results[5].error, /登录已过期/);
});

test("fetchSingleChapterDetail survives partial tab 404 and still returns valid quiz from sibling tab", async () => {
  const item = {
    id: "ch1",
    kind: "chapter",
    title: "第一章 细胞损伤",
    origin: "https://mooc1.chaoxing.com",
    courseId: "100",
    clazzId: "200",
    chapterId: "300",
    cpi: "400"
  };

  const res = await fetchSingleChapterDetail(item, {
    maxRetries: 0,
    retryBaseMs: 0,
    signal: null,
    detectBlocked: () => "",
    parseHtml: (html) => new JSDOM(html).window.document,
    fetchRetry: async (url) => {
      if (url.includes("studentstudyAjax")) {
        return { html: `<span id="dct1">视频</span><span id="dct2">测验</span>`, finalUrl: url };
      }
      if (url.includes("num=0")) {
        throw new Error("HTTP 404");
      }
      if (url.includes("num=1")) {
        return {
          html: `<script>mArg = {"attachments":[{"type":"workid","property":{"workid":"999","enc":"abc"}}],"defaults":{"courseid":"100","clazzId":"200","knowledgeid":"300","cpi":"400"}};</script>`,
          finalUrl: url
        };
      }
      return {
        html: `<div class="questionLi"><div class="mark_name">1. (单选题) 坏死的核变化</div><ul class="mark_letter"><li>A. 核固缩</li></ul><div class="mark_answer"><span class="rightAnswerContent">A</span></div></div>`,
        finalUrl: url
      };
    }
  });

  assert.equal(res.ok, true);
  assert.equal(res.work.questions.length, 1);
  assert.match(res.work.questions[0].title, /坏死的核变化/);
});

test("resolveQuestionAnswer supports answerLettersOnly for numbered shared-option answers and end-answer omits mismatched inlineRuns", () => {
  const q = {
    number: 1,
    answer: "(1) A：不灌不流\n(2) C：少灌少流\n(3) D：灌大于流",
    answerCompact: "(1) A；(2) C；(3) D",
    answerRuns: [{ text: "verbose inline" }]
  };
  const lettersOnly = resolveQuestionAnswer(q, false, true);
  assert.equal(lettersOnly.inline, "(1) A；(2) C；(3) D");
  assert.equal(lettersOnly.inlineRuns, null);

  let capturedTitleRuns = "unset";
  buildEndAnswerSection([q], false, {
    createSectionHeading: (t) => ({ heading: t }),
    createQuestionTitleParagraph: (num, text, opts) => {
      capturedTitleRuns = opts.titleRuns;
      return { num, text };
    }
  });
  assert.equal(capturedTitleRuns, null);
});

test("groupQuestionsByType keeps mixed-type composite sharedContext blocks atomic and classifies extended objective types", () => {
  assert.equal(isObjectiveType("A3/A4型题"), true);
  assert.equal(isObjectiveType("匹配题"), true);
  assert.equal(isObjectiveType("简答题"), false);

  const shared = { id: "case-1", text: "共用病例材料" };
  const groups = groupQuestionsByType([
    { type: "单选题", title: "独立单选" },
    { type: "单选题", title: "材料小题1", sharedContext: shared },
    { type: "简答题", title: "材料小题2", sharedContext: shared },
    { type: "多选题", title: "独立多选" }
  ]);

  assert.deepEqual(groups.map((g) => g.type), ["单选题", "复合题", "多选题"]);
  assert.equal(groups[1].items.length, 2);
});

test("formatWorkAnkiTsv renders native HTML tables in both normal and Cloze Anki cards", () => {
  const dom = new JSDOM(`<!doctype html><html><body>
    <div class="questionLi">
      <div class="mark_name">1. (单选题) 下表提示（ ）
        <table><thead><tr><th>项目</th><th>数值</th></tr></thead><tbody><tr><td>pH</td><td>7.20</td></tr></tbody></table>
      </div>
      <ul class="mark_letter"><li>A. 酸中毒</li><li>B. 碱中毒</li></ul>
      <div class="mark_answer"><span class="rightAnswerContent">A</span></div>
    </div>
  </body></html>`);
  const work = extractWork(dom.window.document);

  const normalTsv = formatWorkAnkiTsv(work, { clozeMode: false });
  assert.match(normalTsv, /<table class="q-table">/);
  assert.equal(normalTsv.includes("项目 | 数值"), false);

  const clozeTsv = formatWorkAnkiTsv(work, { clozeMode: true });
  assert.match(clozeTsv, /\{\{c1::酸中毒\}\}/);
  assert.match(clozeTsv, /<table class="q-table">/);
});
