import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import JSZip from "jszip";
import {
  buildBatchZipFilename,
  buildMergedFilename,
  createBatchZipBlob,
  createMergedDocumentBlob
} from "../src/batch/batch-docx.js";
import { fetchAllWorkListPages, runBatchFetch } from "../src/batch/batch-fetcher.js";
import { prepareBatchWorks } from "../src/batch/batch-transform.js";
import {
  buildWorkListPageUrl,
  extractPageContext,
  extractWorkListPage,
  mergeFrameContexts
} from "../src/content/work-list-extractor.js";

const PAGE1_HTML = `
  <!doctype html>
  <div class="work-progress-box">28/30</div>
  <div class="has-content">
    <div class="bottomList" aria-label="作业列表">
      <ul>
        <li onclick="goTask(this);" data="https://mooc1.chaoxing.com/mooc-ans/mooc2/work/task?courseId=1&classId=2&workId=101&answerId=9001&enc=aaa" role="link">
          <div class="right-content">
            <p class="overHidden2 fl">第一章 绪论与药效学自测</p>
            <p class="status fl">已完成</p>
          </div>
        </li>
        <li onclick="goTask(this);" data="https://mooc1.chaoxing.com/mooc-ans/mooc2/work/task?courseId=1&classId=2&workId=102&answerId=0&enc=bbb" role="link">
          <div class="right-content">
            <p class="overHidden2 fl">第二章 传出神经药（未交）</p>
            <p class="status fl">未交</p>
          </div>
        </li>
      </ul>
    </div>
  </div>
  <div id="page" class="pageDiv">
    <ul>
      <li class="xl-active">1</li>
      <li>2</li>
    </ul>
  </div>
`;

const PAGE2_HTML = `
  <!doctype html>
  <div class="has-content">
    <div class="bottomList" aria-label="作业列表">
      <ul>
        <li onclick="goTask(this);" data="https://mooc1.chaoxing.com/mooc-ans/mooc2/work/task?courseId=1&classId=2&workId=103&answerId=9003&enc=ccc" role="link">
          <div class="right-content">
            <p class="overHidden2 fl">第三章 心血管系统药自测</p>
            <p class="status fl">已完成</p>
          </div>
        </li>
      </ul>
    </div>
  </div>
  <div id="page" class="pageDiv">
    <ul>
      <li>1</li>
      <li class="xl-active">2</li>
    </ul>
  </div>
`;

const EXAM_LIST_HTML = `
  <!doctype html>
  <div class="bottomList" aria-label="考试列表">
    <ul>
      <li data="https://mooc1.chaoxing.com/exam-ans/exam/test/reVersionPaperMarkContentNew?courseId=1&id=501" role="link">
        <div class="right-content">
          <p class="overHidden2 fl">第2次阶段性考试</p>
          <p class="status fl">已完成</p>
        </div>
      </li>
      <li data="https://mooc1.chaoxing.com/exam-ans/exam/test/look?courseId=1&id=502" role="link">
        <div class="right-content">
          <p class="overHidden2 fl">期末考试</p>
          <p class="status fl">未开始</p>
        </div>
      </li>
    </ul>
  </div>
`;

const DETAIL_HTML_1 = `
  <!doctype html><title>作业详情</title>
  <div class="detailsHead"><h2 class="mark_title">第一章 绪论与药效学自测</h2></div>
  <div class="mark_item">
    <div class="questionLi" data="1">
      <h3 class="mark_name">1. <span class="colorShallow">(单选题)</span><span class="qtContent">药物半衰期是指</span></h3>
      <ul class="mark_letter"><li>A. 血药浓度下降一半所需时间</li><li>B. 药物完全消除时间</li></ul>
      <div class="mark_key">
        <span><i>我的答案:</i><span class="stuAnswerContent">B</span></span>
        <span><i>正确答案:</i><span class="rightAnswerContent">A</span></span>
      </div>
      <div class="mark_score"><div class="mark_judge_name"><span class="marking_cuo"></span></div></div>
    </div>
  </div>
`;

const DETAIL_HTML_3 = `
  <!doctype html><title>作业详情</title>
  <div class="detailsHead"><h2 class="mark_title">第三章 心血管系统药自测</h2></div>
  <div class="mark_item">
    <div class="questionLi" data="2">
      <h3 class="mark_name">1. <span class="colorShallow">(判断题)</span><span class="qtContent">硝酸甘油可用于缓解心绞痛。</span></h3>
      <ul class="mark_letter"><li>A. 对</li><li>B. 错</li></ul>
      <div class="mark_key">
        <span><i>我的答案:</i><span class="stuAnswerContent">对</span></span>
        <span><i>正确答案:</i><span class="rightAnswerContent">对</span></span>
      </div>
      <div class="mark_score"><div class="mark_judge_name"><span class="marking_dui"></span></div></div>
    </div>
  </div>
`;

function parseWithJsdom(html, url) {
  return new JSDOM(html, { url }).window.document;
}

test("extractWorkListPage & mergeFrameContexts detect homework list and exam list", () => {
  const shellDom = new JSDOM(
    `<dl class="classDl"><dd class="textHidden colorDeep" title="药理学2.0">药理学2.0</dd></dl>`,
    { url: "https://mooc2-ans.chaoxing.com/mooc2-ans/mycourse/stu?pageHeader=8" }
  );
  const iframeDom = new JSDOM(PAGE1_HTML, {
    url: "https://mooc1.chaoxing.com/mooc2/work/list?courseId=1&classId=2&cpi=3&enc=xyz"
  });

  const merged = mergeFrameContexts([
    { frameId: 0, result: extractPageContext(shellDom.window.document) },
    { frameId: 7, result: extractPageContext(iframeDom.window.document) }
  ]);

  assert.equal(merged.mode, "batch");
  assert.equal(merged.courseName, "药理学2.0");
  assert.equal(merged.workList.listKind, "work");
  assert.equal(merged.workList.totalPages, 2);
  assert.equal(merged.workList.progressText, "28/30");
  assert.equal(merged.workList.items[0].exportable, true);
  assert.equal(merged.workList.items[1].exportable, false);

  const page2Url = buildWorkListPageUrl(merged.workList.listUrl, 2);
  assert.match(page2Url, /\/mooc-ans\/mooc2\/work\/list/);
  assert.match(page2Url, /pageNum=2/);

  // Exam list page detection
  const examUrl = "https://mooc1.chaoxing.com/exam-ans/mooc2/exam/exam-list?courseid=1";
  const examList = extractWorkListPage(parseWithJsdom(EXAM_LIST_HTML, examUrl), { pageUrl: examUrl });
  assert.equal(examList.listKind, "exam");
  assert.equal(examList.items.length, 2);
  assert.equal(examList.items[0].exportable, true);
  assert.equal(examList.items[1].exportable, false);
  assert.match(buildWorkListPageUrl(examUrl, 2), /\/exam-ans\/mooc2\/exam\/exam-list.*pageNum=2/);
});

test("fetchAllWorkListPages & runBatchFetch retry transient errors and output outline-enabled DOCX & ZIP", async () => {
  const listUrl = "https://mooc1.chaoxing.com/mooc2/work/list?courseId=1&classId=2&enc=xyz";
  const seed = extractWorkListPage(parseWithJsdom(PAGE1_HTML, listUrl), { pageUrl: listUrl });

  const scanned = await fetchAllWorkListPages(seed, {
    delayMs: 0,
    retryBaseMs: 0,
    parseHtml: parseWithJsdom,
    fetcher: async (url) => ({ html: PAGE2_HTML, finalUrl: url })
  });

  assert.equal(scanned.items.length, 3);
  const exportable = scanned.items.filter((item) => item.exportable);

  let transientAttempts = 0;
  const outcomes = await runBatchFetch(exportable, {
    delayMs: 0,
    retryBaseMs: 0,
    maxRetries: 2,
    parseHtml: parseWithJsdom,
    fetcher: async (url) => {
      if (url.includes("workId=101")) {
        transientAttempts += 1;
        if (transientAttempts === 1) {
          const err = new Error("HTTP 429");
          err.status = 429;
          throw err;
        }
        return { html: DETAIL_HTML_1, finalUrl: url.replace("/task?", "/view?") };
      }
      return { html: DETAIL_HTML_3, finalUrl: url.replace("/task?", "/view?") };
    }
  });

  assert.equal(transientAttempts, 2);
  assert.equal(outcomes[0].ok, true);
  assert.equal(outcomes[0].work.questions[0].isMyAnswerWrong, true);
  assert.equal(outcomes[0].work.stats.wrongCount, 1);
  assert.equal(outcomes[1].ok, true);
  assert.equal(outcomes[1].work.questions[0].isMyAnswerWrong, false);

  const works = outcomes.map((entry) => entry.work);

  // Verify Word Navigation Pane outline levels with zero keep-marker squares
  const mergedBlob = await createMergedDocumentBlob(works, { answerMode: "end" });
  const mergedZip = await JSZip.loadAsync(await mergedBlob.arrayBuffer());
  const mergedXml = await mergedZip.file("word/document.xml").async("string");
  assert.match(mergedXml, /<w:outlineLvl w:val="0"\/>/);
  assert.match(mergedXml, /<w:outlineLvl w:val="1"\/>/);
  assert.doesNotMatch(mergedXml, /<w:keepLines\/>|<w:keepNext\/>/);
  assert.equal(buildMergedFilename("药理学2.0", 1, "inline", true), "药理学2.0-错题本(1份)-含答案.docx");
  assert.equal(buildBatchZipFilename("药理学2.0", 2, "inline", true), "药理学2.0-错题批量(2份)-含答案.zip");

  const zipBlob = await createBatchZipBlob(works, { answerMode: "inline" });
  const archive = await JSZip.loadAsync(await zipBlob.arrayBuffer());
  assert.deepEqual(Object.keys(archive.files).sort(), [
    "01-第一章 绪论与药效学自测-含答案.docx",
    "02-第三章 心血管系统药自测-含答案.docx"
  ]);
});

test("prepareBatchWorks supports reverseOrder, deduplicate, and wrongOnly filtering", () => {
  const sampleWorks = [
    {
      documentTitle: "第2章",
      questions: [
        { number: 1, title: "重复题干", options: ["A. 甲", "B. 乙"], isMyAnswerWrong: true },
        { number: 2, title: "第2章正确题", options: ["A. 一", "B. 二"], isMyAnswerWrong: false }
      ]
    },
    {
      documentTitle: "第1章",
      questions: [
        { number: 1, title: "重复题干！", options: ["A. 甲", "B. 乙"], isMyAnswerWrong: true },
        { number: 2, title: "第1章错题", options: ["A. X", "B. Y"], isMyAnswerWrong: true }
      ]
    }
  ];

  const dedupReversed = prepareBatchWorks(sampleWorks, {
    reverseOrder: true,
    deduplicate: true,
    wrongOnly: false
  });
  assert.deepEqual(
    dedupReversed.works.map((w) => w.documentTitle),
    ["第1章", "第2章"]
  );
  assert.equal(dedupReversed.removedDuplicates, 1);
  assert.equal(dedupReversed.totalQuestions, 3);

  const wrongOnly = prepareBatchWorks(sampleWorks, {
    reverseOrder: true,
    deduplicate: true,
    wrongOnly: true
  });
  assert.equal(wrongOnly.works.length, 1);
  assert.equal(wrongOnly.works[0].documentTitle, "第1章");
  assert.equal(wrongOnly.skippedEmptyWorks, 1);
  assert.equal(wrongOnly.totalQuestions, 2);
});
