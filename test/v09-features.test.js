import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { buildAltExportFilename } from "../src/content/alt-export.js";
import { imageEntryToDataUrl, resolveImageSrc } from "../src/content/image-loader.js";
import { buildExamPrintHtml } from "../src/content/print-export.js";
import {
  buildOfflineQuizHtml,
  parseObjectiveAnswerLetters
} from "../src/content/quiz-export.js";
import { buildBatchZipFilename, buildMergedFilename } from "../src/batch/batch-docx.js";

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
