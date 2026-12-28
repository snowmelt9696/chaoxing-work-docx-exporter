import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import JSZip from "jszip";
import { hydrateWrongBookWork } from "../src/batch/wrong-book-fetcher.js";
import { createDocumentBlob } from "../src/content/docx-export.js";
import { extractWork } from "../src/content/extractor.js";
import { extractPageContext, mergeFrameContexts } from "../src/content/work-list-extractor.js";
import { createFrameWatcher, detectDeepPageContext } from "../src/userscript/frame-detect.js";

const WRONG_BOOK_URL =
  "https://mooc2-ans.chaoxing.com/mooc2-ans/wrongque/page?courseid=265777323&clazzid=152033230&cpi=415283047";

const SAMPLE_WRONG_BOOK_HTML = `<!doctype html><html><body>
  <input type="hidden" id="courseid" value="265777323" />
  <input type="hidden" id="clazzid" value="152033230" />
  <input type="hidden" id="cpi" value="415283047" />
  <input type="hidden" id="stuId" value="349043966" />
  <input type="hidden" id="pageNum" value="1" />
  <input type="hidden" id="totalPage" value="1" />
  <input type="hidden" id="queType" value="" />
  <div class="main wronggather-page">
    <div id="wrong">
      <div class="wrong-topic-lists TiMu">
        <div class="wrong-topic-list wrong-DanXuan">
          <div class="topic-lists"><div class="topic-list"><div class="maxwidthTxt">
            <div class="topic-title-con padBom20">
              <div class="topic-title fs0 colorDeep">
                <span class="topic-number fs15 fl">5.</span>
                <span class="fs15 colorShallow">[单选题]</span>
                <span class="topic-txt fs15"><p>β肾上腺素受体拮抗药的脂溶性对其生物利用度有何影响？</p></span>
              </div>
              <div class="delete-con" recordid="16189507">
                <img class="delete-img" src="/mooc2-ans/images/wrongQuestion/icon-delete.png" width="32" height="32" alt="">
                <span class="fs14 fr">删除</span>
              </div>
            </div>
            <div class="fs14 lineheight20">
              <ul class="topic-options colorDeep">
                <li class="topic-option-list option-wrong"><span class="option-icon"></span><span class="option-txt">A. <p>脂溶性越高，生物利用度越低</p></span></li>
                <li class="topic-option-list option-correct"><span class="option-icon"></span><span class="option-txt">B. <p>脂溶性越高，生物利用度越高</p></span></li>
                <li class="topic-option-list"><span class="option-icon"></span><span class="option-txt">C. <p>脂溶性不影响生物利用度</p></span></li>
              </ul>
              <ul class="marginL30">
                <li class="topic-answer-lists answer-my"><span class="fl fontBold">我的答案：</span><div class="option-txt"><span>A</span><span class="element-invisible-hidden">:</span></div></li>
                <li class="topic-answer-lists answer-default"><span class="fl fontBold">正确答案：</span><div class="option-txt"><span>B</span><span class="element-invisible-hidden">:脂溶性越高，生物利用度越高; </span></div></li>
              </ul>
              <dl class="topic-analysis"><dt>答案解析：</dt><dd><p>禁止导出的解析内容</p></dd></dl>
              <dl class="topic-analysis topic-zhoshi-main"><dt>知识点：</dt><dd><span class="topicBtn">β受体阻断药</span></dd></dl>
            </div>
          </div></div></div>
        </div>

        <div class="wrong-topic-list wrong-DanXuan">
          <div class="topic-lists"><div class="topic-list"><div class="maxwidthTxt">
            <div class="topic-title-con">
              <div class="topic-title">
                <span class="topic-number">12.</span>
                <span class="colorShallow">[共用选项题]</span>
                <span class="topic-txt"></span>
              </div>
              <div class="delete-con" recordid="16189512"><span>删除</span></div>
            </div>
            <div class="fs14">
              <ul class="marginL30">
                <li class="topic-answer-lists clearfix">
                  <p class="fontBold">(1)-(3) 题共用备选答案：</p>
                  <p>A. 不灌不流</p>
                  <p>C. 少灌少流、灌少于流</p>
                  <p>D. 灌而少流，灌大于流</p>
                </li>
                <li class="topic-answer-lists answer-my"><p class="fontBold">我的答案：CCC</p></li>
                <li class="topic-answer-lists answer-default"><p class="fontBold">正确答案：ACD</p></li>
              </ul>
            </div>
          </div></div></div>
        </div>

        <div class="wrong-topic-list wrong-DanXuan">
          <div class="topic-lists"><div class="topic-list"><div class="maxwidthTxt">
            <div class="topic-title-con">
              <div class="topic-title">
                <span class="topic-number">18.</span>
                <span class="colorShallow">[阅读理解]</span>
                <span class="topic-txt"><p>患者李某，65岁，合并帕金森病与精神分裂症。</p></span>
              </div>
              <div class="delete-con" recordid="16189518"><span>删除</span></div>
            </div>
            <div class="topic-sub-con">
              <div class="topic-sub-list">
                <p class="topic-sub-title"><span>(1) </span><span class="colorShallow">(单选题) </span></p>
                <p>联合口服氯丙嗪与左旋多巴后主要发生何种相互作用？</p>
                <ul class="topic-options">
                  <li class="topic-option-list"><span class="option-txt">A. 协同增效</span></li>
                  <li class="topic-option-list option-correct"><span class="option-txt">B. 药理拮抗</span></li>
                </ul>
                <ul class="topic-answers-panduan">
                  <li class="topic-answer-lists answer-default">我的答案：B</li>
                  <li class="topic-answer-lists answer-default">正确答案：B</li>
                </ul>
              </div>
              <div class="topic-sub-list">
                <p class="topic-sub-title"><span>(2) </span><span class="colorShallow">(单选题) </span></p>
                <p>更适宜换用的抗精神病药是？</p>
                <ul class="topic-options">
                  <li class="topic-option-list option-wrong"><span class="option-txt">A. 氟哌啶醇</span></li>
                  <li class="topic-option-list option-correct"><span class="option-txt">B. 氯氮平</span></li>
                </ul>
                <ul class="topic-answers-panduan">
                  <li class="topic-answer-lists answer-default">我的答案：A</li>
                  <li class="topic-answer-lists answer-default">正确答案：B</li>
                </ul>
              </div>
            </div>
          </div></div></div>
        </div>
      </div>
      <div class="content-bottom" id="loading"><div class="Loading">已经到底了</div></div>
    </div>
  </div>
</body></html>`;

test("official wrong-book extracts single, shared-option, and composite reading questions cleanly", () => {
  const dom = new JSDOM(SAMPLE_WRONG_BOOK_HTML, { url: WRONG_BOOK_URL });
  const work = extractWork(dom.window.document, { baseUrl: WRONG_BOOK_URL });

  assert.equal(work.isWrongBook, true);
  assert.equal(work.wrongBookMeta.hasMore, false);
  assert.equal(work.questions.length, 4);

  const q1 = work.questions[0];
  assert.equal(q1.type, "单选题");
  assert.equal(q1.title, "β肾上腺素受体拮抗药的脂溶性对其生物利用度有何影响？");
  assert.equal(q1.titleImages.length, 0);
  assert.equal(q1.options.length, 3);
  assert.equal(q1.answerCompact, "B");
  assert.equal(q1.answer, "B：脂溶性越高，生物利用度越高");
  assert.equal(q1.myAnswerCompact, "A");
  assert.equal(q1.isMyAnswerWrong, true);
  assert.equal(JSON.stringify(q1).includes("禁止导出的解析内容"), false);
  assert.equal(JSON.stringify(q1).includes("删除"), false);

  const q2 = work.questions[1];
  assert.equal(q2.type, "共用选项题");
  assert.equal(q2.title, "(1)-(3) 题共用备选答案");
  assert.equal(q2.optionItems.length, 3);
  assert.equal(q2.myAnswerCompact, "(1) C；(2) C；(3) C");
  assert.equal(q2.answerCompact, "(1) A；(2) C；(3) D");
  assert.equal(q2.isMyAnswerWrong, true);

  const q3 = work.questions[2];
  const q4 = work.questions[3];
  assert.equal(q3.sharedContext.label, "【共用材料】");
  assert.match(q3.sharedContext.text, /合并帕金森病与精神分裂症/);
  assert.equal(q3.type, "单选题");
  assert.equal(q3.answerCompact, "B");
  assert.equal(q3.isMyAnswerWrong, false);
  assert.equal(q4.sharedContext.text, q3.sharedContext.text);
  assert.equal(q4.answerCompact, "B");
  assert.equal(q4.myAnswerCompact, "A");
  assert.equal(q4.isMyAnswerWrong, true);
});

test("mergeFrameContexts enriches wrong-book title with top course shell name", () => {
  const shellDom = new JSDOM(
    `<!doctype html><html><body><dl class="classDl"><dd class="textHidden colorDeep" title="药理学">药理学</dd></dl></body></html>`,
    { url: "https://mooc2-ans.chaoxing.com/mooc2-ans/mycourse/stu?pageHeader=4" }
  );
  const frameDom = new JSDOM(SAMPLE_WRONG_BOOK_HTML, { url: WRONG_BOOK_URL });

  const merged = mergeFrameContexts([
    { frameId: 0, result: extractPageContext(shellDom.window.document) },
    { frameId: 1, result: extractPageContext(frameDom.window.document) }
  ]);

  assert.equal(merged.mode, "single");
  assert.equal(merged.work.courseName, "药理学");
  assert.equal(merged.work.documentTitle, "药理学-错题集");
});

test("hydrateWrongBookWork POSTs remaining pages, deduplicates overlapping records, and updates stats", async () => {
  const page1Html = SAMPLE_WRONG_BOOK_HTML
    .replace('id="totalPage" value="1"', 'id="totalPage" value="2"')
    .replace('<div class="Loading">已经到底了</div>', "");
  const page1Dom = new JSDOM(page1Html, { url: WRONG_BOOK_URL });
  const initialWork = extractWork(page1Dom.window.document, { baseUrl: WRONG_BOOK_URL });

  assert.equal(initialWork.wrongBookMeta.hasMore, true);
  assert.equal(initialWork.wrongBookMeta.nextPage, 2);

  const requests = [];
  const page2Fragment = `
    <div class="wrong-topic-list wrong-DanXuan">
      <div class="topic-title"><span class="colorShallow">[单选题]</span><span class="topic-txt"><p>重复的第一题</p></span></div>
      <div class="delete-con" recordid="16189507"><span>删除</span></div>
      <ul class="marginL30"><li class="topic-answer-lists answer-default"><div class="option-txt"><span>B</span></div></li></ul>
    </div>
    <div class="wrong-topic-list wrong-DanXuan">
      <div class="topic-title"><span class="colorShallow">[判断题]</span><span class="topic-txt"><p>毛果芸香碱可激动M受体引起缩瞳。</p></span></div>
      <div class="delete-con" recordid="16189999"><span>删除</span></div>
      <ul class="marginL30">
        <li class="topic-answer-lists answer-my"><div class="option-txt"><span>错</span></div></li>
        <li class="topic-answer-lists answer-default"><div class="option-txt"><span>对</span></div></li>
      </ul>
    </div>`;

  const hydrated = await hydrateWrongBookWork(
    initialWork,
    async (url, opts) => {
      requests.push({ url, opts });
      return { html: page2Fragment };
    },
    {
      delayMs: 0,
      parseHtml: (html) => new JSDOM(html, { url: WRONG_BOOK_URL }).window.document
    }
  );

  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, "https://mooc2-ans.chaoxing.com/mooc2-ans/wrongque/data");
  assert.equal(requests[0].opts.method, "POST");
  assert.match(requests[0].opts.body, /pageNum=2/);
  assert.match(requests[0].opts.body, /courseid=265777323/);
  assert.equal(hydrated.questions.length, 5);
  assert.equal(hydrated.questions[4].type, "判断题");
  assert.equal(hydrated.questions[4].answerCompact, "对");
  assert.equal(hydrated.questions[4].number, 5);
  assert.equal(hydrated.stats.total, 5);
  assert.equal(hydrated.wrongBookMeta.hasMore, false);
});

test("empty wrong-book page does not produce a false single-work context", () => {
  const emptyDom = new JSDOM(
    `<!doctype html><html><body><div class="main wronggather-page"><div class="wrong-topic-lists TiMu"></div></div></body></html>`,
    { url: WRONG_BOOK_URL }
  );
  const ctx = extractPageContext(emptyDom.window.document);
  assert.equal(ctx.kind, "none");
});

test("wrong-book work generates valid DOCX blob without analysis or delete noise", async () => {
  const dom = new JSDOM(SAMPLE_WRONG_BOOK_HTML, { url: WRONG_BOOK_URL });
  const work = extractWork(dom.window.document, { baseUrl: WRONG_BOOK_URL });
  const blob = await createDocumentBlob(work, { answerMode: "inline" });
  const zip = await JSZip.loadAsync(Buffer.from(await blob.arrayBuffer()));
  const xml = await zip.file("word/document.xml").async("string");

  assert.match(xml, /脂溶性越高，生物利用度越高/);
  assert.match(xml, /【共用材料】/);
  assert.match(xml, /\(1\) A：不灌不流/);
  assert.equal(xml.includes("禁止导出的解析内容"), false);
  assert.equal(xml.includes("icon-delete"), false);
});

test("createFrameWatcher detects async AJAX render inside child iframe and skips hidden frames", async () => {
  const parentDom = new JSDOM(
    `<!doctype html><html><body>
      <iframe id="hiddenFrame" style="display:none"></iframe>
      <iframe id="ctj"></iframe>
    </body></html>`,
    { url: "https://mooc2-ans.chaoxing.com/mooc2-ans/mycourse/stu?pageHeader=4" }
  );
  const doc = parentDom.window.document;
  const hiddenDoc = new JSDOM(SAMPLE_WRONG_BOOK_HTML, { url: WRONG_BOOK_URL }).window.document;
  const ctjDom = new JSDOM(
    `<!doctype html><html><body><div class="main wronggather-page"><div class="wrong-topic-lists TiMu"></div></div></body></html>`,
    { url: WRONG_BOOK_URL }
  );
  const hiddenFrame = doc.getElementById("hiddenFrame");
  const ctjFrame = doc.getElementById("ctj");
  Object.defineProperty(hiddenFrame, "contentDocument", { value: hiddenDoc });
  Object.defineProperty(ctjFrame, "contentDocument", { value: ctjDom.window.document });

  const prevMO = globalThis.MutationObserver;
  globalThis.MutationObserver = ctjDom.window.MutationObserver;
  try {
    assert.equal(detectDeepPageContext(doc).kind, "none");
    let notified = 0;
    const watcher = createFrameWatcher(() => { notified += 1; });
    watcher.watch(ctjFrame);

    ctjDom.window.document.querySelector(".wrong-topic-lists").innerHTML = `
      <div class="wrong-topic-list"><div class="topic-title"><span class="colorShallow">[单选题]</span>
      <span class="topic-txt"><p>异步加载的错题</p></span></div></div>`;
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(notified >= 1);
    const detected = detectDeepPageContext(doc);
    assert.equal(detected.kind, "work");
    assert.equal(detected.work.isWrongBook, true);
    assert.equal(detected.work.questions[0].title, "异步加载的错题");
    watcher.disconnect();
  } finally {
    globalThis.MutationObserver = prevMO;
  }
});
