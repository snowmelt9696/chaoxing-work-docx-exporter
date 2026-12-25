import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import JSZip from "jszip";
import { buildAltExportFilename } from "../src/content/alt-export.js";
import {
  extractChapterListPage,
  parseChapterCardTabCount,
  parseChapterCardWorkUrls
} from "../src/content/chapter-extractor.js";
import { createDocumentBlob } from "../src/content/docx-export.js";
import { computeOptionColumns, highlightQuestionRuns } from "../src/content/highlight-utils.js";
import { imageEntryToDataUrl, resolveImageSrc } from "../src/content/image-loader.js";
import { buildExamPrintHtml } from "../src/content/print-export.js";
import {
  buildOfflineQuizHtml,
  parseObjectiveAnswerLetters
} from "../src/content/quiz-export.js";
import { extractPageContext } from "../src/content/work-list-extractor.js";
import { buildBatchZipFilename, buildMergedFilename } from "../src/batch/batch-docx.js";
import { fetchSingleWorkDetail } from "../src/batch/batch-fetcher.js";

test("imageEntryToDataUrl and resolveImageSrc embed offline Base64 Data URLs in print and quiz HTML", () => {
  const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const entry = { data: bytes, type: "png", width: 100, height: 80 };
  const dataUrl = imageEntryToDataUrl(entry);
  assert.match(dataUrl, /^data:image\/png;base64,/);

  const imageMap = new Map([["https://p.ananas.chaoxing.com/pic.png", entry]]);
  assert.equal(resolveImageSrc("https://p.ananas.chaoxing.com/pic.png", imageMap), dataUrl);
  assert.equal(resolveImageSrc("https://example.com/other.png", imageMap), "https://example.com/other.png");

  const work = {
    documentTitle: "带图测验",
    questions: [
      {
        number: 1,
        type: "单选题",
        title: "看图选药",
        titleImages: [{ src: "https://p.ananas.chaoxing.com/pic.png", alt: "结构式" }],
        optionItems: [{ label: "A", text: "阿司匹林" }],
        answer: "A：阿司匹林",
        answerCompact: "A"
      }
    ]
  };
  const printHtml = buildExamPrintHtml(work, { answerMode: "inline", imageMap });
  assert.ok(printHtml.includes(dataUrl));
  assert.ok(!printHtml.includes("https://p.ananas.chaoxing.com/pic.png"));
});

test("parseObjectiveAnswerLetters handles single, multi, true/false, and exact option text", () => {
  const opts = [
    { label: "A", text: "对" },
    { label: "B", text: "错" },
    { label: "C", text: "不确定" }
  ];
  assert.deepEqual(parseObjectiveAnswerLetters("A", opts), ["A"]);
  assert.deepEqual(parseObjectiveAnswerLetters("A、C", opts), ["A", "C"]);
  assert.deepEqual(parseObjectiveAnswerLetters("正确", opts), ["A"]);
  assert.deepEqual(parseObjectiveAnswerLetters("×", opts), ["B"]);
  assert.deepEqual(parseObjectiveAnswerLetters("不确定", opts), ["C"]);
});

test("buildOfflineQuizHtml generates safe interactive offline quiz runnable in DOM", () => {
  const sampleWorks = [
    {
      documentTitle: "第1章 总论",
      questions: [
        {
          number: 1,
          type: "单选题",
          sharedContext: { id: "c1", text: "患者血钙 Ca2+ 降低", runs: [{ text: "患者血钙 Ca" }, { text: "2+", superScript: true }, { text: " 降低" }] },
          title: "测试</script><img src=x>题干",
          optionItems: [
            { label: "A", text: "阿托品" },
            { label: "B", text: "肾上腺素" }
          ],
          answer: "A：阿托品",
          answerCompact: "A",
          isMyAnswerWrong: true
        },
        {
          number: 2,
          type: "多选题",
          title: "以下属于 M 受体效应的有",
          optionItems: [
            { label: "A", text: "心率减慢" },
            { label: "B", text: "瞳孔缩小" },
            { label: "C", text: "支气管扩张" }
          ],
          answer: "AB",
          answerCompact: "AB"
        }
      ]
    },
    {
      documentTitle: "第2章 传出神经",
      questions: [
        {
          number: 1,
          type: "简答题",
          title: "简述首过消除",
          optionItems: [],
          answer: "口服药物经胃肠道吸收后经门静脉入肝被代谢灭活。"
        }
      ]
    }
  ];

  const html = buildOfflineQuizHtml(sampleWorks, { docTitle: "药理学</script>刷题" });
  assert.ok(!html.includes("测试</script>"));
  assert.ok(!html.includes("药理学</script>"));
  assert.match(html, /\\u003c\/script>/);
  assert.match(html, /测试&lt;\/script&gt;/);
  assert.match(html, /by snowmelt/);

  const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://quiz.local/" });
  const doc = dom.window.document;
  assert.equal(doc.querySelectorAll(".card").length, 3);
  assert.ok(doc.querySelector("#cx-chap"));

  // 第 1 题点选错误答案 B -> 正确率 0%，错题 1
  const firstOpts = [...doc.querySelectorAll(".card")[0].querySelectorAll(".opt")];
  firstOpts[1].click();
  assert.match(doc.querySelector("#cx-stats").textContent, /已做 1\/3/);
  assert.match(doc.querySelector("#cx-stats").textContent, /错题 1/);

  // 第 2 题多选 A + B 并点击确认 -> 已做 2/3，正确率 50%
  const secondCard = doc.querySelectorAll(".card")[1];
  const secondOpts = [...secondCard.querySelectorAll(".opt")];
  secondOpts[0].click();
  doc.querySelectorAll(".card")[1].querySelectorAll(".opt")[1].click();
  doc.querySelectorAll(".card")[1].querySelector(".act-btn.primary").click();
  assert.match(doc.querySelector("#cx-stats").textContent, /已做 2\/3/);
  assert.match(doc.querySelector("#cx-stats").textContent, /正确率 50%/);

  // 切换到背题模式 -> 直接展示所有答案栏
  doc.querySelector('[data-mode="study"]').click();
  assert.equal(doc.querySelectorAll(".ans").length, 3);
});

test("batch and alt filenames consistently append shuffle and offline-quiz suffixes", () => {
  assert.equal(
    buildMergedFilename("药理学", 5, "inline", { wrongOnly: false, shuffle: true }),
    "药理学-合集-乱序模拟(5份)-含答案.docx"
  );
  assert.equal(
    buildBatchZipFilename("药理学", 5, "end", { wrongOnly: true, shuffle: true }),
    "药理学-错题批量-乱序模拟(5份)-文末答案.zip"
  );
  assert.equal(
    buildAltExportFilename("药理学", { kind: "quiz", wrongOnly: true, shuffle: true, workCount: 5 }),
    "药理学-错题本-乱序模拟(5份)-离线刷题.html"
  );
});

test("highlightQuestionRuns and compactLayout render red keywords, 2-col DOCX, and option grid", async () => {
  const runs = highlightQuestionRuns("下列不属于首选药物的是", [
    { text: "下列不属于" },
    { text: "首选", italics: true },
    { text: "药物的是" }
  ]);
  const highlighted = runs.filter((r) => r.highlight).map((r) => r.text);
  assert.deepEqual(highlighted, ["不属于", "首选"]);
  assert.equal(runs.find((r) => r.text === "首选")?.italics, true);

  const shortOpts = [
    { label: "A", text: "阿托品" },
    { label: "B", text: "肾上腺素" },
    { label: "C", text: "毛果芸香碱" },
    { label: "D", text: "毒扁豆碱" }
  ];
  assert.equal(computeOptionColumns(shortOpts, { compactLayout: false }), 1);
  assert.equal(computeOptionColumns(shortOpts, { compactLayout: true }), 2);

  const work = {
    documentTitle: "药理双栏测试",
    questions: [
      {
        number: 1,
        type: "单选题",
        title: "关于阿托品下列说法不正确的是",
        optionItems: shortOpts,
        answer: "A：阿托品",
        answerCompact: "A"
      }
    ]
  };
  const blob = await createDocumentBlob(work, {
    answerMode: "inline",
    highlightKeywords: true,
    compactLayout: true
  });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file("word/document.xml").async("string");
  assert.match(xml, /w:cols[^>]*w:num="2"/);
  assert.match(xml, /w:color w:val="C81E1E"/);
  assert.match(xml, /<w:tbl>/);
  assert.ok(!xml.includes("keepLines") && !xml.includes("keepNext"));

  const printHtml = buildExamPrintHtml(work, { highlightKeywords: true, compactLayout: true });
  assert.match(printHtml, /class="compact"/);
  assert.match(printHtml, /class="opts-grid-2"/);
  assert.match(printHtml, /<span class="hl">不正确的是<\/span>/);

  const quizHtml = buildOfflineQuizHtml(work, { highlightKeywords: true });
  assert.match(quizHtml, /class=\\"hl\\">不正确的是/);
});

test("extractChapterListPage and fetchSingleWorkDetail scan Chaoxing chapter quizzes and skip video-only chapters", async () => {
  const dirDom = new JSDOM(
    `<!doctype html><body>
      <input id="courseid" value="265777323" />
      <input id="clazzid" value="152033230" />
      <input id="cpi" value="415283047" />
      <div class="chapter_item" onclick="toOld('265777323', '9001', '152033230')">
        <span class="catalog_sbar">1.1</span>
        <span class="catalog_name">药物代谢动力学</span>
        <span class="icon_Completed"></span>
      </div>
      <div class="chapter_item" onclick="toOld('265777323', '9002', '152033230')">
        <span class="catalog_sbar">1.2</span>
        <span class="catalog_name">纯视频章节</span>
      </div>
      <div class="chapter_item" onclick="toOld('265777323', '9003', '152033230')">
        <span class="catalog_sbar">1.3</span>
        <span class="catalog_name">未开放章节</span>
        <span class="icon_lock"></span>
      </div>
    </body>`,
    { url: "https://mooc2-ans.chaoxing.com/mooc2-ans/mycourse/studentcourse?courseId=265777323&clazzid=152033230&cpi=415283047" }
  );

  const ctx = extractPageContext(dirDom.window.document);
  assert.equal(ctx.kind, "work-list");
  assert.equal(ctx.workList.listKind, "chapter");
  assert.equal(ctx.workList.items.length, 3);
  assert.equal(ctx.workList.items[0].title, "1.1 药物代谢动力学");
  assert.equal(ctx.workList.items[0].exportable, true);
  assert.equal(ctx.workList.items[2].exportable, false);

  assert.deepEqual(
    parseChapterCardTabCount(`<span onclick="changeDisplayContent(1, 0, 2)"></span><span onclick="changeDisplayContent(1, 1, 2)"></span>`),
    [0, 1]
  );

  const cardHtml = `<script>try{ mArg = {"defaults":{"knowledgeid":9001,"courseid":"265777323","clazzId":"152033230","cpi":"415283047"},"attachments":[{"type":"video","jobid":"v1"},{"type":"workid","jobid":"work-88","enc":"abc123","property":{"workid":"777","title":"1.1 测验"}}]}; }catch(e){}</script>`;
  const workUrls = parseChapterCardWorkUrls(cardHtml, ctx.workList.items[0]);
  assert.equal(workUrls.length, 1);
  assert.match(workUrls[0], /\/mooc-ans\/api\/work\?.*workId=777.*enc=abc123/);

  const mockFetcher = async (url) => {
    if (url.includes("studentstudyAjax")) return { html: "", finalUrl: url };
    if (url.includes("/api/work") && url.includes("workId=777")) {
      return {
        html: `<div class="TiMu"><div class="Cy_TItle_p">1. 【单选题】章节测验样题</div><ul class="Zy_ulBottom"><li>A. 正确项</li></ul><div class="Py_answer"><span>正确答案：A</span></div></div>`,
        finalUrl: url
      };
    }
    if (url.includes("/knowledge/cards") && url.includes("knowledgeid=9001")) {
      return { html: cardHtml, finalUrl: url };
    }
    if (url.includes("/knowledge/cards") && url.includes("knowledgeid=9002")) {
      return { html: `<script>mArg = {"attachments":[{"type":"video"}]};</script>`, finalUrl: url };
    }
    return { html: "", finalUrl: url };
  };

  const res1 = await fetchSingleWorkDetail(ctx.workList.items[0], {
    fetcher: mockFetcher,
    parseHtml: (h) => new JSDOM(h).window.document
  });
  assert.equal(res1.ok, true);
  assert.equal(res1.work.questions.length, 1);
  assert.equal(res1.work.documentTitle, "1.1 药物代谢动力学");

  const res2 = await fetchSingleWorkDetail(ctx.workList.items[1], {
    fetcher: mockFetcher,
    parseHtml: (h) => new JSDOM(h).window.document
  });
  assert.equal(res2.ok, true);
  assert.equal(res2.skipped, true);
  assert.equal(res2.error, "无测验");
});
