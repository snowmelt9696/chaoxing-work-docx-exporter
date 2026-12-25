import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { JSDOM } from "jsdom";
import { fetchSingleWorkDetail } from "../src/batch/batch-fetcher.js";
import {
  parseChapterCardTabCount,
  parseChapterCardWorkUrls
} from "../src/content/chapter-extractor.js";
import {
  buildFontDecodeMap,
  decodeBase64Bytes,
  findCodePointByHash,
  sha1FirstWord
} from "../src/content/cxsecret-decoder.js";
import tableData from "../src/content/cxsecret-table.json" with { type: "json" };
import { extractWork } from "../src/content/extractor.js";
import { buildWorkListPageUrl, extractWorkListPage } from "../src/content/work-list-extractor.js";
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

function buildSyntheticTtf(entries) {
  // 构造含 head/maxp/loca(format1)/cmap(format12)/glyf 的最小合法 TTF，验证二进制解析闭环
  const glyfChunks = [new Uint8Array([0, 0, 0, 0])]; // gid 0 (.notdef)
  for (const e of entries) glyfChunks.push(e.glyphBytes);
  const loca = new Uint8Array((glyfChunks.length + 1) * 4);
  const locaView = new DataView(loca.buffer);
  let glyfTotal = 0;
  glyfChunks.forEach((c, idx) => {
    locaView.setUint32(idx * 4, glyfTotal);
    glyfTotal += c.length;
  });
  locaView.setUint32(glyfChunks.length * 4, glyfTotal);
  const glyf = new Uint8Array(glyfTotal);
  let pos = 0;
  for (const c of glyfChunks) { glyf.set(c, pos); pos += c.length; }

  const head = new Uint8Array(54);
  new DataView(head.buffer).setInt16(50, 1); // indexToLocFormat = 1 (long)
  const maxp = new Uint8Array(6);
  new DataView(maxp.buffer).setUint16(4, glyfChunks.length);

  const cmap = new Uint8Array(12 + 16 + entries.length * 12);
  const cv = new DataView(cmap.buffer);
  cv.setUint16(2, 1); // 1 subtable
  cv.setUint16(4, 3); cv.setUint16(6, 10); cv.setUint32(8, 12);
  cv.setUint16(12, 12); // format 12
  cv.setUint32(24, entries.length);
  entries.forEach((e, idx) => {
    const off = 28 + idx * 12;
    cv.setUint32(off, e.obfuscatedCp);
    cv.setUint32(off + 4, e.obfuscatedCp);
    cv.setUint32(off + 8, idx + 1);
  });

  const recs = [["cmap", cmap], ["glyf", glyf], ["head", head], ["loca", loca], ["maxp", maxp]];
  const dirLen = 12 + recs.length * 16;
  const totalLen = dirLen + recs.reduce((s, [, b]) => s + b.length, 0);
  const out = new Uint8Array(totalLen);
  const ov = new DataView(out.buffer);
  ov.setUint32(0, 0x00010000);
  ov.setUint16(4, recs.length);
  let dataOff = dirLen;
  recs.forEach(([tag, buf], i) => {
    const d = 12 + i * 16;
    for (let k = 0; k < 4; k += 1) out[d + k] = tag.charCodeAt(k);
    ov.setUint32(d + 8, dataOff);
    ov.setUint32(d + 12, buf.length);
    out.set(buf, dataOff);
    dataOff += buf.length;
  });
  return out;
}

test("cxsecret SHA-1, offline table, TTF decoder, clean title, and double-number stripping work end-to-end", () => {
  for (const sample of ["", "abc", "x".repeat(55), "x".repeat(56), "x".repeat(64), "病理学font-cxsecret".repeat(12)]) {
    const bytes = new TextEncoder().encode(sample);
    const expected = createHash("sha1").update(bytes).digest().readUInt32BE(0);
    assert.equal(sha1FirstWord(bytes), expected);
  }

  const offlineTable = decodeBase64Bytes(tableData.b64);
  assert.equal(offlineTable.length, tableData.entries * 6);
  assert.ok(tableData.entries >= 20000);

  // 用自定义小映射表构建真实二进制 TTF，测试完整 HTML 抽取与解密流程
  const pairs = [
    ["婴", "性", "g-xing"],
    ["嘹", "瘤", "g-liu"],
    ["嘓", "子", "g-zi"],
    ["嘊", "宫", "g-gong"]
  ].map(([obf, real, tag]) => {
    const glyphBytes = new TextEncoder().encode(tag);
    return {
      obfuscatedCp: obf.codePointAt(0),
      realCp: real.codePointAt(0),
      hash: sha1FirstWord(glyphBytes),
      glyphBytes
    };
  });
  pairs.sort((a, b) => a.hash - b.hash);
  const miniTable = new Uint8Array(pairs.length * 6);
  const mv = new DataView(miniTable.buffer);
  pairs.forEach((p, idx) => {
    mv.setUint32(idx * 6, p.hash);
    mv.setUint16(idx * 6 + 4, p.realCp);
  });
  assert.equal(findCodePointByHash(miniTable, pairs[0].hash), pairs[0].realCp);

  const ttfBytes = buildSyntheticTtf(pairs);
  const decodedMap = buildFontDecodeMap(ttfBytes, miniTable);
  assert.equal(decodedMap.get("婴".codePointAt(0)), "性");
  assert.equal(decodedMap.get("嘹".codePointAt(0)), "瘤");

  // 验证 extractWork 标题去重（只取 h3）、二次题号清理且不伤小数
  const dom = new JSDOM(`<!doctype html><html><body>
    <div class="CeYan">
      <div class="ceyan_name"><h3>章节练习 10</h3><p>题量: 29 满分: 100.0 截止时间: 2033-12-29</p></div>
      <div class="TiMu"><div class="Zy_TItle"><i class="fl">1</i><div class="qtContent"><span class="newZy_TItle">【单选题】</span><p>35.女性生殖系统最常见肿瘤</p></div></div>
        <ul class="Zy_ulTop qtDetail"><li>A、子宫平滑肌瘤</li></ul>
        <div class="correctAnswer"><div class="answerCon">A</div></div>
      </div>
      <div class="TiMu"><div class="Zy_TItle"><i class="fl">2</i><div class="qtContent"><span class="newZy_TItle">【单选题】</span><p>15.6 岁婴儿发热</p></div></div>
        <ul class="Zy_ulTop qtDetail"><li>A、1.5cm</li></ul>
        <div class="correctAnswer"><div class="answerCon">A</div></div>
      </div>
    </div>
  </body></html>`);
  const work = extractWork(dom.window.document);
  assert.equal(work.documentTitle, "章节练习 10");
  assert.equal(work.questions[0].title, "女性生殖系统最常见肿瘤");
  assert.equal(work.questions[1].title, "15.6 岁婴儿发热");
});

test("mooc2 exam-list parses viewExamAnswer/lookUpPaper/goTest and follows look->transfer->paper", async () => {
  const listUrl = "https://mooc1.chaoxing.com/exam-ans/mooc2/exam/exam-list?courseid=265777323&clazzid=152033230&cpi=415283047&openc=bb1d";
  const listDom = new JSDOM(`<!doctype html><html><body>
    <input id="courseId" value="265777323"><input id="classId" value="152033230"><input id="cpi" value="415283047"><input id="openc" value="bb1d">
    <div class="bottomList"><ul>
      <li><div onclick="viewExamAnswer('11786727','173096969')"><p class="overHidden2">分阶段考核五</p><p class="status">已完成</p><a href="https://stat2-ans.chaoxing.com/study-knowledge/ans">智能分析</a></div></li>
      <li><div onclick="goTest('265777323',11823633,173110762)"><p class="overHidden2">补考-2026</p><p class="status">未开始</p></div></li>
      <li><div onclick="lookUpPaper('11558871','215536353','589184444',1,'4e9f')"><p class="overHidden2">16 肺功能不全</p><p class="status">已过期</p></div></li>
    </ul></div>
    <div id="page"><ul><li class="xl-active">1</li><li>2</li></ul></div>
  </body></html>`, { url: listUrl });

  const parsed = extractWorkListPage(listDom.window.document, { pageUrl: listUrl });
  assert.equal(parsed.listKind, "exam");
  assert.equal(parsed.totalPages, 2);
  assert.equal(parsed.items.length, 3);
  assert.equal(parsed.items[0].exportable, true);
  assert.match(parsed.items[0].taskUrl, /\/exam-ans\/exam\/test\/look\?.*examId=11786727&examAnswerId=173096969/);
  assert.equal(parsed.items[1].exportable, false);
  assert.equal(parsed.items[2].exportable, true);
  assert.match(parsed.items[2].taskUrl, /\/exam-ans\/exam\/lookPaper\?.*paperId=589184444/);
  assert.match(buildWorkListPageUrl(listUrl, 2), /pageNum=2.*topicid=0|topicid=0.*pageNum=2/);

  const detail = await fetchSingleWorkDetail(parsed.items[0], {
    parseHtml: (html, url) => new JSDOM(html, { url }).window.document,
    fetcher: async (url) => {
      if (url.includes("/exam/test/look")) {
        return {
          finalUrl: url,
          html: `<a class="btnBlue" href="/exam-ans/mycourse/transfer?moocId=265777323&refer=%2Fexam-ans%2Fexam%2Ftest%2FreVersionPaperMarkContentNew%3FcourseId%3D265777323%26id%3D173096969">查看试卷详情</a>`
        };
      }
      return {
        finalUrl: "https://mooc1.chaoxing.com/exam-ans/exam/test/reVersionPaperMarkContentNew?courseId=265777323&id=173096969",
        html: `<h2 class="mark_title">分阶段考核五</h2><div class="questionLi"><h3 class="mark_name">1. (单选题) 阿托品阻断的受体是</h3><ul class="mark_letter"><li>A. M受体</li><li>B. N受体</li></ul><div class="mark_key"><span class="rightAnswerContent">A</span></div></div>`
      };
    }
  });
  assert.equal(detail.ok, true);
  assert.equal(detail.work.documentTitle, "分阶段考核五");
  assert.equal(detail.work.questions.length, 1);
  assert.equal(detail.work.questions[0].answer, "A：M受体");
});
