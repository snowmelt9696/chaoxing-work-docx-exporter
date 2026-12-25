import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import JSZip from "jszip";
import {
  invertFilteredExportable,
  selectFilteredExportable
} from "../src/batch/batch-controller.js";
import { prepareBatchWorks } from "../src/batch/batch-transform.js";
import {
  formatWorkAnkiTsv,
  formatWorkMarkdown,
  formatWorkPlainText
} from "../src/content/alt-export.js";
import { convertQuestionToCloze } from "../src/content/cloze-transform.js";
import { createDocumentBlob } from "../src/content/docx-export.js";
import { extractWork } from "../src/content/extractor.js";
import { buildExamPrintHtml } from "../src/content/print-export.js";
import { filterAndOrderQuestions } from "../src/content/question-filter.js";
import { extractWorkListPage } from "../src/content/work-list-extractor.js";

const B1_EXAM_HTML = `<!doctype html><html><body>
  <h2 class="mark_title">11 休克与缺氧测验</h2>
  <div class="questionLi" id="question886361497" data="886361497">
    <h3 class="mark_name colorDeep">21. <span class="colorShallow">(B1型题, 2.0 分)</span>
      <span class="qtContent"><p>【B1型题】\n(18-19)共用备选答案</p></span>
    </h3>
    <p class="B-info qtDetail">(1)-(2) 题共用备选答案：</p>
    <ul class="mark_letter qtDetail">
      <li>A.<p>取决于CO<sub>2</sub>max</p></li>
      <li>B.<p>取决于PAO<sub>2</sub>和肺换气功能</p></li>
      <li>C.<p>取决于外呼吸功能</p></li>
      <li>D.<p>取决于PaO<sub>2</sub>和Hb的质</p></li>
    </ul>
    <div class="B_stem qtDetail">
      <li style="margin-bottom: 16px">(1) <p>【单选题】动脉血氧分压(PaO<sub>2</sub>)</p></li>
      <li style="margin-bottom: 16px">(2) <p>【单选题】动脉血氧饱和度(SaO<sub>2</sub>)</p></li>
    </div>
    <div class="mark_answer"><div class="mark_key"><dl class="mark_sort">
      <dd class="colorDeep"><i class="fontWeight">我的答案：</i>
        <p class="B_daan stuAnswerContent"><span>(1) B</span></p>
        <p class="B_daan stuAnswerContent"><span>(2) D</span></p>
      </dd>
      <dd class="colorGreen"><i class="fontWeight">正确答案：</i>
        <p class="B_daan rightAnswerContent"><span>(1) B</span><span>(2) D</span></p>
      </dd>
    </dl></div></div>
  </div>
  <div class="questionLi" id="question886368039" data="886368039">
    <h3 class="mark_name colorDeep">24. <span class="colorShallow">(共用选项题, 8.0 分)</span>
      <span class="qtContent">【共用选项题】</span>
    </h3>
    <p class="B-info qtDetail">(1)-(3) 题共用备选答案：</p>
    <ul class="mark_letter qtDetail">
      <li>A.不灌不流</li>
      <li>B.灌而多流、灌少于流</li>
      <li>C.少灌少流、灌少于流</li>
      <li>D.灌而少流，灌大于流</li>
    </ul>
    <div class="B_stem qtDetail">
      <li>(1) 【单选题】休克微循环衰竭期微循环灌流特点是</li>
      <li>(2) 【单选题】休克微循环缺血期微循环灌流特点是</li>
      <li>(3) 【单选题】休克微循环淤血期微循环灌流特点是</li>
    </div>
    <div class="mark_answer"><div class="mark_key"><dl class="mark_sort">
      <dd class="colorDeep"><i class="fontWeight">我的答案：</i>
        <p class="B_daan stuAnswerContent"><span>(1) C</span></p>
        <p class="B_daan stuAnswerContent"><span>(2) C</span></p>
        <p class="B_daan stuAnswerContent"><span>(3) C</span></p>
      </dd>
      <dd class="colorGreen"><i class="fontWeight">正确答案：</i>
        <p class="B_daan rightAnswerContent"><span>(1) A</span><span>(2) C</span><span>(3) D</span></p>
      </dd>
    </dl></div></div>
  </div>
</body></html>`;

test("extractWork expands B1 and shared-option questions with sub-stems, shared options, and per-sub answers", async () => {
  const dom = new JSDOM(B1_EXAM_HTML, { url: "https://mooc1.chaoxing.com/exam-ans/exam/test/reVersionPaperMarkContentNew" });
  const work = extractWork(dom.window.document);

  assert.equal(work.questions.length, 5);
  assert.equal(work.questions[0].type, "B1型题");
  assert.equal(work.questions[0].title, "动脉血氧分压(PaO2)");
  assert.equal(work.questions[0].sharedContext.label, "【共用备选答案】");
  assert.match(work.questions[0].sharedContext.text, /A\. 取决于CO2max/);
  assert.equal(work.questions[0].answer, "B：取决于PAO2和肺换气功能");
  assert.equal(work.questions[0].isMyAnswerCorrect, true);
  assert.equal(work.questions[0].isMyAnswerWrong, false);

  assert.equal(work.questions[1].title, "动脉血氧饱和度(SaO2)");
  assert.equal(work.questions[1].sharedContext.id, work.questions[0].sharedContext.id);
  assert.equal(work.questions[1].answer, "D：取决于PaO2和Hb的质");

  // 共用选项题：第 (1) 题答错，第 (2) 题答对，第 (3) 题答错
  assert.equal(work.questions[2].type, "共用选项题");
  assert.equal(work.questions[2].title, "休克微循环衰竭期微循环灌流特点是");
  assert.equal(work.questions[2].answer, "A：不灌不流");
  assert.equal(work.questions[2].isMyAnswerWrong, true);
  assert.equal(work.questions[3].isMyAnswerCorrect, true);
  assert.equal(work.questions[3].isMyAnswerWrong, false);
  assert.equal(work.questions[4].title, "休克微循环淤血期微循环灌流特点是");
  assert.equal(work.questions[4].answer, "D：灌而少流，灌大于流");
  assert.equal(work.questions[4].isMyAnswerWrong, true);

  // 客观题筛选保留 B1 / 共用选项题；错题筛选只留答错的小题
  assert.equal(filterAndOrderQuestions(work.questions, { typeScope: "objective" }).length, 5);
  const wrongOnly = filterAndOrderQuestions(work.questions, { wrongOnly: true });
  assert.equal(wrongOnly.length, 2);
  assert.equal(wrongOnly[0].title, "休克微循环衰竭期微循环灌流特点是");
  assert.equal(wrongOnly[1].title, "休克微循环淤血期微循环灌流特点是");

  // Cloze 挖空速背句能正确解析共用选项文本
  const clz = convertQuestionToCloze(work.questions[0]);
  assert.equal(clz.hasAnswer, true);
  assert.equal(clz.answerText, "取决于PAO2和肺换气功能");

  // DOCX / Print / Markdown / Anki / PlainText 均保留共用备选答案与小题题干
  const blob = await createDocumentBlob(work, { answerMode: "inline" });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file("word/document.xml").async("string");
  assert.equal((xml.match(/【共用备选答案】/g) ?? []).length, 2);
  assert.match(xml, /休克微循环衰竭期微循环灌流特点是/);
  assert.match(xml, /动脉血氧饱和度/);

  const md = formatWorkMarkdown(work, { answerMode: "inline" });
  assert.match(md, /\*\*【共用备选答案】\*\*/);
  assert.match(md, /休克微循环淤血期微循环灌流特点是/);
  const printHtml = buildExamPrintHtml(work, { answerMode: "inline" });
  assert.match(printHtml, /<b>【共用备选答案】<\/b><br>/);
  const anki = formatWorkAnkiTsv(work);
  assert.match(anki, /【共用备选答案】/);
  const plain = formatWorkPlainText(work);
  assert.match(plain, /【共用备选答案】\nA\. 取决于CO2max/);

  // 开启 answerLettersOnly 后：选择题/B1型题仅输出选项字母，不附带选项正文，非选择题不受影响
  const lettersOnlyMd = formatWorkMarkdown(work, { answerMode: "inline", answerLettersOnly: true });
  assert.match(lettersOnlyMd, />\s*\*\*正确答案：\*\*\s*B\n/);
  assert.doesNotMatch(lettersOnlyMd, /正确答案：\*\*\s*B：取决于/);
  const lettersOnlyPrint = buildExamPrintHtml(work, { answerMode: "inline", answerLettersOnly: true });
  assert.match(lettersOnlyPrint, /正确答案：<\/span>A<\/div>/);
  const lettersOnlyPlain = formatWorkPlainText(work, { answerMode: "inline", answerLettersOnly: true });
  assert.match(lettersOnlyPlain, /正确答案：D\n/);
  const lettersOnlyDocx = await createDocumentBlob(work, { answerMode: "inline", answerLettersOnly: true });
  const lettersZip = await JSZip.loadAsync(await lettersOnlyDocx.arrayBuffer());
  const lettersXml = await lettersZip.file("word/document.xml").async("string");
  assert.doesNotMatch(lettersXml, /A：不灌不流/);
  assert.match(lettersXml, /正确答案：.*>A</);
});

test("expired exam items are excluded from default/bulk selection and skipNoAnswer filters unanswered items", () => {
  const listUrl = "https://mooc1.chaoxing.com/exam-ans/mooc2/exam/exam-list?courseid=215536353&clazzid=151767085";
  const listDom = new JSDOM(`<!doctype html><html><body>
    <input id="courseId" value="215536353"><input id="classId" value="151767085">
    <div class="bottomList"><ul>
      <li><div onclick="viewExamAnswer('101','201')"><p class="overHidden2">9-缺氧</p><p class="status">已完成</p></div></li>
      <li><div onclick="lookUpPaper('102','215536353','302',1,'abc')"><p class="overHidden2">16 肺功能不全</p><p class="status">已过期</p></div></li>
      <li><div onclick="goTest('215536353',103,0)"><p class="overHidden2">期末考试</p><p class="status">未开始</p></div></li>
    </ul></div>
  </body></html>`, { url: listUrl });

  const parsed = extractWorkListPage(listDom.window.document, { pageUrl: listUrl });
  assert.equal(parsed.items[0].exportable, true);
  assert.equal(parsed.items[0].isExpired, false);
  assert.equal(parsed.items[1].exportable, true);
  assert.equal(parsed.items[1].isExpired, true);
  assert.equal(parsed.items[2].exportable, false);

  const selected = new Set();
  selectFilteredExportable(parsed.items, selected, "");
  assert.deepEqual([...selected], ["101"]);
  invertFilteredExportable(parsed.items, selected, "");
  assert.deepEqual([...selected], []);

  const works = [
    {
      documentTitle: "9-缺氧",
      questions: [
        { type: "单选题", title: "有标准答案题", answer: "A：正确", myAnswer: "A", isMyAnswerCorrect: true },
        { type: "单选题", title: "仅答对我的答案", answer: "", myAnswer: "B：对", isMyAnswerCorrect: true },
        { type: "单选题", title: "完全无答案题", answer: "", myAnswer: "", isMyAnswerCorrect: false }
      ]
    },
    {
      documentTitle: "16 肺功能不全（已过期）",
      questions: [
        { type: "单选题", title: "过期无答案1", answer: "", myAnswer: "" },
        { type: "单选题", title: "过期无答案2", answer: "", myAnswer: "" }
      ]
    }
  ];

  // 开启 skipNoAnswer（未开 fallback）：仅保留 1 题，已过期整卷被跳过
  const strict = prepareBatchWorks(works, { skipNoAnswer: true, answerMode: "inline" });
  assert.equal(strict.works.length, 1);
  assert.equal(strict.totalQuestions, 1);
  assert.equal(strict.skippedNoAnswerCount, 4);
  assert.equal(strict.skippedEmptyWorks, 1);

  // 同时开启 useCorrectMyAnswerFallback：保留 2 题
  const withFallback = prepareBatchWorks(works, {
    skipNoAnswer: true,
    useCorrectMyAnswerFallback: true,
    answerMode: "inline"
  });
  assert.equal(withFallback.totalQuestions, 2);
  assert.equal(withFallback.skippedNoAnswerCount, 3);

  // answerMode 为 none（空白卷）时不跳过无答案题
  const blankExam = prepareBatchWorks(works, { skipNoAnswer: true, answerMode: "none" });
  assert.equal(blankExam.works.length, 2);
  assert.equal(blankExam.totalQuestions, 5);
  assert.equal(blankExam.skippedNoAnswerCount, 0);
});
