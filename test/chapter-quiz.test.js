import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import {
  parseChapterCardTabCount,
  parseChapterCardWorkUrls
} from "../src/content/chapter-extractor.js";
import { extractWork } from "../src/content/extractor.js";
import { detectDeepPageContext } from "../src/userscript/frame-detect.js";

test("parseChapterCardWorkUrls skips leading mArg=null/{} and supports single-quoted iframe[data]", () => {
  const htmlWithLeadingNull = `
    <script>
      var mArg = null;
      var mArg = {};
      try {
        mArg = {"defaults":{"knowledgeid":"211713263","courseid":"206293836","clazzId":"152283761","cpi":"415283047","ktoken":"kt123"},"attachments":[{"type":"workid","jobid":"work-e720","enc":"enc456","property":{"workid":"e720"}}]};
      } catch (e) {}
    </script>
  `;
  const urls = parseChapterCardWorkUrls(htmlWithLeadingNull, { origin: "https://mooc2-ans.chaoxing.com" });
  assert.equal(urls.length, 1);
  assert.match(urls[0], /^https:\/\/mooc1\.chaoxing\.com\/mooc-ans\/api\/work\?/);
  assert.match(urls[0], /workId=e720/);
  assert.match(urls[0], /enc=enc456/);
  assert.match(urls[0], /ktoken=kt123/);

  const singleQuoteHtml = `<iframe src="/ananas/modules/work/index.html" data='{"workid":"abc999","_jobid":"work-abc999","worktype":"workA"}'></iframe>`;
  const fallbackUrls = parseChapterCardWorkUrls(singleQuoteHtml, {
    origin: "https://mooc2-ans.chaoxing.com",
    chapterId: "211713263",
    courseId: "206293836",
    clazzId: "152283761",
    cpi: "415283047"
  });
  assert.equal(fallbackUrls.length, 1);
  assert.match(fallbackUrls[0], /workId=abc999/);
  assert.match(fallbackUrls[0], /originJobId=work-abc999/);
});

test("parseChapterCardTabCount handles cardcount, changeDisplayContent(num, total), and dctN tabs", () => {
  assert.deepEqual(
    parseChapterCardTabCount('<input id="cardcount" type="hidden" value="3">'),
    [0, 1, 2]
  );
  assert.deepEqual(
    parseChapterCardTabCount('<li onclick="changeDisplayContent(1, 2, 211713263)">测验</li>'),
    [0, 1]
  );
  assert.deepEqual(
    parseChapterCardTabCount('<span id="dct1">视频</span><span id="dct2">测验</span>'),
    [0, 1]
  );
});

test("extractWork cleanly parses selectWorkQuestionYiPiYue chapter quiz DOM", () => {
  const quizHtml = `<!doctype html><html><body>
    <div class="CeYan">
      <div class="ceyan_name"><h3>章节练习1</h3></div>
      <div class="TiMu newTiMu ans-cc singleQuesId" id="question401964029">
        <div class="Zy_TItle clearfix">
          <i class="fl">1</i>
          <div class="clearfix font-cxsecret fontLabel qtContent">
            <span class="newZy_TItle">【单选题】</span>
            <p>脾、肾梗死灶肉眼检查的主要特点为</p>
          </div>
        </div>
        <form><ul class="Zy_ulTop qtDetail" tabindex="-1" aria-hidden="true">
          <li class="clearfix"><i class="fl">A、</i><a style="text-decoration: none;" tabindex="-1" aria-hidden="true"><p>多呈楔形、灰白色、界限清楚</p></a></li>
          <li class="clearfix"><i class="fl">B、</i><a style="text-decoration: none;" tabindex="-1" aria-hidden="true"><p>不规则形、暗红色</p></a></li>
        </ul></form>
        <div class="newAnswerBx">
          <div class="myAnswerBx">
            <div class="myAnswer"><span class="answerFont fl">我的答案：</span><div class="fl answerCon">A</div></div>
            <div class="answerScore"><span class="marking_dui"></span><span class="scoreNum">1.4</span>分</div>
          </div>
          <div class="correctAnswerBx">
            <div class="correctAnswer"><span class="answerFont fl">正确答案：</span><div class="fl answerCon">A</div></div>
          </div>
        </div>
      </div>
    </div>
  </body></html>`;
  const dom = new JSDOM(quizHtml, { url: "https://mooc1.chaoxing.com/mooc-ans/work/selectWorkQuestionYiPiYue" });
  const work = extractWork(dom.window.document);
  assert.equal(work.documentTitle, "章节练习1");
  assert.equal(work.questions.length, 1);
  assert.equal(work.questions[0].type, "单选题");
  assert.equal(work.questions[0].title, "脾、肾梗死灶肉眼检查的主要特点为");
  assert.deepEqual(work.questions[0].options, [
    "A. 多呈楔形、灰白色、界限清楚",
    "B. 不规则形、暗红色"
  ]);
  assert.equal(work.questions[0].answer, "A：多呈楔形、灰白色、界限清楚");
  assert.equal(work.questions[0].myAnswerCompact, "A");
  assert.equal(work.questions[0].isMyAnswerCorrect, true);
});

test("detectDeepPageContext penetrates nested same-origin iframes on studentstudy", () => {
  const innerDom = new JSDOM(
    `<div class="CeYan"><div class="ceyan_name"><h3>章节练习1</h3></div>
      <div class="TiMu"><div class="Zy_TItle"><div class="qtContent"><span class="newZy_TItle">【单选题】</span><p>肺淤血最常见于</p></div></div>
      <ul class="Zy_ulTop qtDetail"><li>A、左心衰竭</li><li>B、右心衰竭</li></ul>
      <div class="correctAnswer"><div class="answerCon">A</div></div></div></div>`,
    { url: "https://mooc1.chaoxing.com/mooc-ans/work/selectWorkQuestionYiPiYue" }
  );
  const midDom = new JSDOM(`<iframe id="frame_content"></iframe>`, {
    url: "https://mooc1.chaoxing.com/ananas/modules/work/index.html"
  });
  Object.defineProperty(midDom.window.document.getElementById("frame_content"), "contentDocument", {
    value: innerDom.window.document
  });
  const topDom = new JSDOM(`<iframe id="iframe"></iframe>`, {
    url: "https://mooc1.chaoxing.com/mycourse/studentstudy?chapterId=211713263"
  });
  Object.defineProperty(topDom.window.document.getElementById("iframe"), "contentDocument", {
    value: midDom.window.document
  });

  const discovered = [];
  const ctx = detectDeepPageContext(topDom.window.document, (f) => discovered.push(f.id));
  assert.equal(ctx.kind, "work");
  assert.equal(ctx.work.documentTitle, "章节练习1");
  assert.equal(ctx.work.questions.length, 1);
  assert.deepEqual(discovered, ["iframe", "frame_content"]);
});
