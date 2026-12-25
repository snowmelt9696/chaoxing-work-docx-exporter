import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { JSDOM } from "jsdom";
import JSZip from "jszip";
import { putImageCacheEntry } from "../src/batch/batch-export-runner.js";
import {
  detectBlockedPageError,
  fetchAllWorkListPages,
  fetchSingleWorkDetail
} from "../src/batch/batch-fetcher.js";
import { applyRowResult } from "../src/batch/batch-ui.js";
import {
  buildChapterCardsUrl,
  buildChapterStudyAjaxUrl,
  extractChapterListPage,
  parseChapterCardWorkUrls
} from "../src/content/chapter-extractor.js";
import { convertQuestionToCloze } from "../src/content/cloze-transform.js";
import { createDocumentBlob } from "../src/content/docx-export.js";
import { extractWork } from "../src/content/extractor.js";
import { loadWorkImages, resolveImageSrc } from "../src/content/image-loader.js";
import { buildExamPrintHtml } from "../src/content/print-export.js";
import { extractNodeImages, stripIllegalXmlChars } from "../src/content/text-utils.js";
import { extractWorkListPage } from "../src/content/work-list-extractor.js";
import { loadPopupPreferences, savePopupPreferences } from "../src/shared/extension-storage.js";
import { createUserscriptHtmlFetcher } from "../src/userscript/gm-bridge.js";

test("stripIllegalXmlChars removes XML 1.0 control chars and lone surrogates without corrupting DOCX", async () => {
  const dirty = "阿托品\x00\x07\x0B\x0C\x1F\uD800治疗\uFFFE窦缓\n换行保留";
  const clean = stripIllegalXmlChars(dirty);
  assert.equal(clean, "阿托品治疗窦缓\n换行保留");

  const dom = new JSDOM(
    `<!doctype html><body><div class="questionLi">
      <h3 class="mark_name">1. (单选题) 药物\x01\x02作用<sup>2+\x07</sup>机制</h3>
      <ul class="mark_letter"><li>A. 抑制\x1FM受体</li></ul>
      <div class="mark_key"><span class="rightAnswerContent">A</span></div>
    </div></body>`
  );
  const work = extractWork(dom.window.document);
  assert.equal(work.questions[0].title, "药物作用2+机制");
  const blob = await createDocumentBlob(work, { answerMode: "inline" });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file("word/document.xml").async("string");
  assert.doesNotMatch(xml, /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/);
});

test("URL whitelists block javascript:, data:image/svg+xml, and file: schemes in images and lists", () => {
  const dom = new JSDOM(
    `<!doctype html><body><div id="box">
      <img src="JavaScript:alert(1)">
      <img src="data:image/svg+xml,<svg onload=alert(1)>">
      <img src="file:///C:/Windows/win.ini">
      <img src="https://p.chaoxing.com/ok.png">
      <img src="data:image/png;base64,iVBORw0KGgo=">
    </div></body>`,
    { url: "https://mooc1.chaoxing.com/work" }
  );
  const imgs = extractNodeImages(dom.window.document.getElementById("box"), "https://mooc1.chaoxing.com/work");
  assert.deepEqual(
    imgs.map((i) => i.src),
    ["https://p.chaoxing.com/ok.png", "data:image/png;base64,iVBORw0KGgo="]
  );

  assert.equal(resolveImageSrc("javascript:alert(1)", null), "");
  assert.equal(resolveImageSrc("data:image/svg+xml;base64,abc", null), "");
  assert.equal(resolveImageSrc("https://p.chaoxing.com/ok.png", null), "https://p.chaoxing.com/ok.png");

  const listDom = new JSDOM(
    `<!doctype html><body><div class="bottomList"><ul>
      <li data="JavaScript:evil()"><p class="overHidden2">恶意项</p><p class="status">已完成</p></li>
      <li data="file:///etc/passwd"><p class="overHidden2">本地文件</p><p class="status">已完成</p></li>
      <li data="https://mooc1.chaoxing.com/work/view?workId=101"><p class="overHidden2">正常作业</p><p class="status">已完成</p></li>
    </ul></div></body>`,
    { url: "https://mooc1.chaoxing.com/work/list" }
  );
  const list = extractWorkListPage(listDom.window.document);
  assert.equal(list.items.length, 1);
  assert.equal(list.items[0].title, "正常作业");
});

test("loadWorkImages skips oversized images (>10MB) without crashing", async () => {
  const work = {
    questions: [
      {
        titleImages: [{ src: "https://p.chaoxing.com/huge.png", alt: "huge" }],
        optionItems: []
      }
    ]
  };
  const hugeBytes = new Uint8Array(10 * 1024 * 1024 + 16);
  hugeBytes.set([0x89, 0x50, 0x4e, 0x47]);
  const res = await loadWorkImages(work, {
    fetcher: async () => ({ bytes: hugeBytes, mimeType: "image/png", blob: null })
  });
  assert.equal(res.loadedCount, 0);
  assert.equal(res.failedCount, 1);
});

test("detectBlockedPageError catches HTTP 200 CAPTCHA/login pages and chapter fetcher marks error instead of skipped", async () => {
  assert.match(detectBlockedPageError("<html><title>用户登录</title></html>", "https://mooc1.chaoxing.com/work"), /登录已过期/);
  assert.match(detectBlockedPageError("<html><body>操作过于频繁，请输入验证码</body></html>", "https://mooc1.chaoxing.com/cards"), /安全验证|频控/);
  assert.equal(detectBlockedPageError('<div class="TiMu">请输入验证码相关题目</div>', "https://mooc1.chaoxing.com/work"), "");

  const chItem = {
    id: "ch-9",
    kind: "chapter",
    chapterId: "9",
    courseId: "1",
    clazzId: "2",
    origin: "https://mooc1.chaoxing.com",
    title: "1.1 测试章节"
  };
  const outcome = await fetchSingleWorkDetail(chItem, {
    fetcher: async (url) => ({
      html: "<html><body>访问过于频繁，请完成滑动验证</body></html>",
      finalUrl: url
    }),
    parseHtml: (h) => new JSDOM(h).window.document
  });
  assert.equal(outcome.ok, false);
  assert.match(outcome.error, /安全验证|频控/);

  // 分页扫描第 2 页失败时保留第 1 页已扫数据而不是整体抛错
  const seed = {
    listUrl: "https://mooc1.chaoxing.com/mooc2/work/list?courseId=1",
    currentPage: 1,
    totalPages: 2,
    items: [{ id: "1", title: "第1页作业", status: "已完成", taskUrl: "https://mooc1.chaoxing.com/work/1", exportable: true }]
  };
  const scanned = await fetchAllWorkListPages(seed, {
    delayMs: 0,
    maxRetries: 0,
    fetcher: async () => { throw new Error("网络抖动"); },
    parseHtml: (h) => new JSDOM(h).window.document
  });
  assert.equal(scanned.items.length, 1);
  assert.deepEqual(scanned.failedPages, [2]);
});

test("Cloze aligns rich-run blanks accurately and preserves image-only choice options", async () => {
  // 模拟 title 与 titleRuns 空格数不一致（title 含 4 空格，titleRuns 含 1 空格）
  const richQ = {
    number: 1,
    type: "单选题",
    title: "心脏β1受体激动可引起（    ）效应",
    titleRuns: [
      { text: "心脏β" },
      { text: "1", subScript: true },
      { text: "受体激动可引起（ ）效应" }
    ],
    optionItems: [
      { label: "A", text: "正性变力" },
      { label: "B", text: "心率减慢" }
    ],
    answer: "A：正性变力",
    answerCompact: "A"
  };
  const clz = convertQuestionToCloze(richQ);
  const full = clz.segments.map((s) => (s.kind === "cloze" ? `[${s.text}]` : s.text)).join("");
  assert.equal(full, "心脏β1受体激动可引起[正性变力]效应");

  // 纯图片选项保留原选项和图片，不静默丢图
  const imgChoiceQ = {
    number: 2,
    type: "单选题",
    title: "下列结构式属于阿司匹林的是（ ）",
    optionItems: [
      { label: "A", text: "", fullText: "A.", images: [{ src: "https://p.chaoxing.com/a.png", alt: "结构A" }] },
      { label: "B", text: "", fullText: "B.", images: [{ src: "https://p.chaoxing.com/b.png", alt: "结构B" }] }
    ],
    answer: "A",
    answerCompact: "A"
  };
  const imgClz = convertQuestionToCloze(imgChoiceQ);
  assert.equal(imgClz.keepOptions, true);
  assert.equal(imgClz.optionItems.length, 2);
  assert.match(imgClz.note, /图片/);

  const printHtml = buildExamPrintHtml(
    { documentTitle: "药化", questions: [imgChoiceQ] },
    { answerMode: "inline", clozeMode: true }
  );
  assert.match(printHtml, /https:\/\/p\.chaoxing\.com\/a\.png/);
});

test("putImageCacheEntry enforces LRU cap, applyRowResult updates in-place, and popup prefs persist", async () => {
  const cache = new Map();
  putImageCacheEntry(cache, "img1", { id: 1 }, 2);
  putImageCacheEntry(cache, "img2", { id: 2 }, 2);
  putImageCacheEntry(cache, "img1", { id: 1 }, 2); // 刷新 img1 为最新
  putImageCacheEntry(cache, "img3", { id: 3 }, 2); // 应淘汰最旧的 img2
  assert.deepEqual([...cache.keys()], ["img1", "img3"]);

  const dom = new JSDOM("<!doctype html><span class='row-result'></span>");
  const span = dom.window.document.querySelector("span");
  applyRowResult(span, { text: "20 题 · 答案 20/20", tone: "done" }, true);
  assert.equal(span.className, "row-result done");
  assert.equal(span.textContent, "20 题 · 答案 20/20");

  const mem = {};
  const prevChrome = globalThis.chrome;
  globalThis.chrome = {
    storage: {
      local: {
        get: async (k) => ({ [k]: mem[k] }),
        set: async (obj) => Object.assign(mem, obj)
      }
    }
  };
  try {
    assert.deepEqual(await loadPopupPreferences(), {
      highlightKeywords: false,
      compactLayout: false,
      clozeMode: false,
      answerLettersOnly: false
    });
    await savePopupPreferences({ highlightKeywords: true, compactLayout: true, clozeMode: true, answerLettersOnly: true });
    assert.deepEqual(await loadPopupPreferences(), {
      highlightKeywords: true,
      compactLayout: true,
      clozeMode: true,
      answerLettersOnly: true
    });
  } finally {
    globalThis.chrome = prevChrome;
  }
});

test("mooc2-ans chapter directory maps study/cards/work APIs to mooc1.chaoxing.com and userscript uses GM_xmlhttpRequest cross-origin", async () => {
  const dom = new JSDOM(
    `<!doctype html><body>
      <div class="chapter_item" onclick="toOld('206293836', '211713263', '152283761', 0)">
        <span class="catalog_sbar">2.6</span>
        <span class="catalog_name">章节测验</span>
        <span class="icon_Completed"></span>
      </div>
    </body>`,
    { url: "https://mooc2-ans.chaoxing.com/mooc2-ans/mycourse/studentcourse?courseid=206293836&clazzid=152283761&cpi=415283047" }
  );
  const list = extractChapterListPage(dom.window.document);
  assert.equal(list.items.length, 1);
  assert.equal(list.items[0].origin, "https://mooc1.chaoxing.com");
  assert.match(list.items[0].taskUrl, /^https:\/\/mooc1\.chaoxing\.com\/mooc-ans\/knowledge\/cards\?/);
  assert.match(buildChapterCardsUrl({ origin: "https://mooc2-ans.chaoxing.com", courseId: "1", clazzId: "2", chapterId: "3" }), /^https:\/\/mooc1\.chaoxing\.com\/mooc-ans\/knowledge\/cards\?/);
  assert.match(buildChapterStudyAjaxUrl({ origin: "https://mooc2-ans.chaoxing.com", courseId: "1", clazzId: "2", chapterId: "3" }), /^https:\/\/mooc1\.chaoxing\.com\/mooc-ans\/mycourse\/studentstudyAjax\?/);

  const cardHtml = `<script>mArg = {"defaults":{"knowledgeid":211713263,"courseid":"206293836","clazzId":"152283761","cpi":"415283047","ktoken":"kt999","utenc":"ut888"},"attachments":[{"type":"workid","jobid":"work-abc","enc":"enc777","property":{"workid":"abc"}}]};</script>`;
  const urls = parseChapterCardWorkUrls(cardHtml, { ...list.items[0], origin: "https://mooc2-ans.chaoxing.com" });
  assert.equal(urls.length, 1);
  assert.match(urls[0], /^https:\/\/mooc1\.chaoxing\.com\/mooc-ans\/api\/work\?/);
  assert.match(urls[0], /ktoken=kt999/);
  assert.match(urls[0], /originJobId=work-abc/);
  assert.match(urls[0], /skipHeader=true/);

  const prevGm = globalThis.GM_xmlhttpRequest;
  const prevLoc = globalThis.location;
  let calledUrl = "";
  globalThis.location = { href: "https://mooc2-ans.chaoxing.com/mooc2-ans/mycourse/studentcourse", origin: "https://mooc2-ans.chaoxing.com" };
  globalThis.GM_xmlhttpRequest = (opts) => {
    calledUrl = opts.url;
    opts.onload({ status: 200, responseText: "<div>ok</div>", finalUrl: "https://mooc1.chaoxing.com/final" });
    return { abort() {} };
  };
  try {
    const fetcher = createUserscriptHtmlFetcher();
    const res = await fetcher("https://mooc1.chaoxing.com/mooc-ans/knowledge/cards?courseid=1");
    assert.equal(calledUrl, "https://mooc1.chaoxing.com/mooc-ans/knowledge/cards?courseid=1");
    assert.equal(res.html, "<div>ok</div>");
    assert.equal(res.finalUrl, "https://mooc1.chaoxing.com/final");

    globalThis.GM_xmlhttpRequest = (opts) => {
      opts.onerror({ error: "not_whitelisted" });
      return { abort() {} };
    };
    await assert.rejects(
      () => fetcher("https://mooc1.chaoxing.com/mooc-ans/knowledge/cards?courseid=1"),
      (err) => err.retryable === false && /油猴拦截/.test(err.message)
    );
  } finally {
    globalThis.GM_xmlhttpRequest = prevGm;
    globalThis.location = prevLoc;
  }

  const buildSrc = readFileSync("scripts/build.mjs", "utf8");
  assert.doesNotMatch(buildSrc, /@connect\s+\*\.chaoxing\.com/);
  assert.match(buildSrc, /@connect\s+chaoxing\.com/);
  assert.match(buildSrc, /@connect\s+mooc1\.chaoxing\.com/);
});
