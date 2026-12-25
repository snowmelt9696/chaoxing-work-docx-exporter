import assert from "node:assert/strict";
import test from "node:test";
import JSZip from "jszip";
import { buildExportFilename, createDocumentBlob } from "../src/content/docx-export.js";
import { loadWorkImages } from "../src/content/image-loader.js";

// 合法 1x1 像素透明 PNG 字节（含标准 IHDR 宽高信息）
const SAMPLE_PNG_BYTES = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x44, 0x41,
  0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
  0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82
]);

const singleTypeWork = {
  documentTitle: "第2次阶段性考试",
  courseName: "病理生理学",
  workName: "第2次阶段性考试",
  questions: [
    {
      number: 1,
      type: "单选题",
      title: "示例题目一",
      titleImages: [],
      options: ["A. 选项一", "B. 选项二"],
      optionItems: [
        { label: "A", text: "选项一", fullText: "A. 选项一", images: [] },
        { label: "B", text: "选项二", fullText: "B. 选项二", images: [] }
      ],
      answer: "A：选项一",
      answerCompact: "A",
      myAnswer: "A：选项一",
      myAnswerCompact: "A",
      isMyAnswerCorrect: true
    }
  ]
};

async function readDocxParts(blob) {
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file("word/document.xml").async("string");
  const footerEntry = Object.keys(zip.files).find((name) => /^word\/footer\d+\.xml$/.test(name));
  const footerXml = footerEntry ? await zip.file(footerEntry).async("string") : "";
  return { zip, xml, footerXml };
}

test("createDocumentBlob uses modern exam-sheet typography without Word margin keep-marker squares", async () => {
  const blob = await createDocumentBlob(singleTypeWork, { answerMode: "none" });
  const { xml, footerXml } = await readDocxParts(blob);

  assert.doesNotMatch(xml, /第2次阶段性考试|一、单选题|正确答案/);
  assert.doesNotMatch(xml, /<w:keepLines\/>|<w:keepNext\/>/);
  assert.match(xml, /w:eastAsia="SimSun"/);
  assert.match(xml, /w:ascii="Times New Roman"/);
  assert.match(xml, /<w:ind w:left="420" w:hanging="420"\/>/);
  assert.match(xml, /<w:ind w:left="780" w:hanging="360"\/>/);
  assert.match(xml, /<w:sz w:val="24"/);
  assert.match(xml, /<w:sz w:val="23"/);
  assert.match(footerXml, /PAGE/);
  assert.match(footerXml, /NUMPAGES/);
});

test("createDocumentBlob supports styled inline answers, aligned 5-column end answer table, and mixed-type section headers", async () => {
  const mixedWork = {
    documentTitle: "临床24级医学伦理学第3次测试",
    questions: [
      ...singleTypeWork.questions,
      {
        number: 2,
        type: "判断题",
        title: "临床诊断伦理包括问诊伦理。",
        titleImages: [],
        options: ["A. 对", "B. 错"],
        optionItems: [
          { label: "A", text: "对", fullText: "A. 对", images: [] },
          { label: "B", text: "错", fullText: "B. 错", images: [] }
        ],
        answer: "错",
        answerCompact: "错",
        myAnswer: "错",
        myAnswerCompact: "错",
        isMyAnswerCorrect: true
      }
    ]
  };

  const inlineXml = (await readDocxParts(await createDocumentBlob(mixedWork, { answerMode: "inline" }))).xml;
  assert.match(inlineXml, /一、单选题/);
  assert.match(inlineXml, /二、判断题/);
  assert.match(inlineXml, /w:color="1D6F42"/);
  assert.match(inlineXml, /w:fill="F4F8F6"/);
  assert.match(inlineXml, /正确答案：/);
  assert.match(inlineXml, /A：选项一/);
  assert.match(inlineXml, />错</);

  const endXml = (await readDocxParts(await createDocumentBlob(mixedWork, { answerMode: "end" }))).xml;
  assert.doesNotMatch(endXml, /正确答案：/);
  assert.match(endXml, /参考答案/);
  assert.match(endXml, /<w:tbl>/);
  assert.match(endXml, />1\. </);
  assert.match(endXml, />2\. </);
});

test("createDocumentBlob supports optional fallback to verified correct student answers with distinct blue accent", async () => {
  const hiddenAnswerWork = {
    documentTitle: "医学伦理学第1次测试",
    questions: [
      {
        ...singleTypeWork.questions[0],
        answer: "",
        answerCompact: "",
        myAnswer: "A：选项一",
        myAnswerCompact: "A",
        isMyAnswerCorrect: true
      }
    ]
  };

  const strictXml = (
    await readDocxParts(
      await createDocumentBlob(hiddenAnswerWork, {
        answerMode: "inline",
        useCorrectMyAnswerFallback: false
      })
    )
  ).xml;
  assert.doesNotMatch(strictXml, /正确答案|参考答案/);

  const fallbackXml = (
    await readDocxParts(
      await createDocumentBlob(hiddenAnswerWork, {
        answerMode: "inline",
        useCorrectMyAnswerFallback: true
      })
    )
  ).xml;
  assert.match(fallbackXml, /参考答案：/);
  assert.doesNotMatch(fallbackXml, /答对作答/);
  assert.match(fallbackXml, /w:color="2563EB"/);
  assert.match(fallbackXml, /w:fill="EFF6FF"/);

  const fallbackEndXml = (
    await readDocxParts(
      await createDocumentBlob(hiddenAnswerWork, {
        answerMode: "end",
        useCorrectMyAnswerFallback: true
      })
    )
  ).xml;
  assert.match(fallbackEndXml, /<w:tbl>/);
  assert.doesNotMatch(fallbackEndXml, /答对作答/);
});

test("createDocumentBlob embeds loaded images and falls back to [图片] when image fetch fails", async () => {
  const imageWork = {
    documentTitle: "含图题库",
    questions: [
      {
        ...singleTypeWork.questions[0],
        titleImages: [
          { src: "https://p.ananas.chaoxing.com/ok.png", alt: "切片图", width: 200, height: 100 },
          { src: "https://p.ananas.chaoxing.com/broken.png", alt: "缺失图", width: 200, height: 100 }
        ]
      }
    ]
  };

  const { imageMap, loadedCount, failedCount } = await loadWorkImages(imageWork, {
    fetcher: async (url) => {
      if (url.endsWith("ok.png")) {
        return { bytes: SAMPLE_PNG_BYTES, mimeType: "image/png" };
      }
      throw new Error("404");
    }
  });

  assert.equal(loadedCount, 1);
  assert.equal(failedCount, 1);

  const blob = await createDocumentBlob(imageWork, { answerMode: "inline", imageMap });
  const { zip, xml } = await readDocxParts(blob);
  const mediaFiles = Object.entries(zip.files)
    .filter(([name, entry]) => name.startsWith("word/media/") && !entry.dir)
    .map(([name]) => name);

  assert.equal(mediaFiles.length, 1);
  assert.match(xml, /<w:drawing>/);
  assert.match(xml, /\[图片：缺失图\]/);
});

test("createDocumentBlob renders Word super/subscripts, shared clinical passage once, and supports single-page wrongOnly", async () => {
  const shared = {
    id: "case-500",
    text: "患者，男，62岁，PaO2 降低。",
    runs: [{ text: "患者，男，62岁，PaO" }, { text: "2", subScript: true }, { text: " 降低。" }],
    images: []
  };
  const medWork = {
    documentTitle: "药理学病例自测",
    questions: [
      {
        number: 1,
        type: "单选题",
        sharedContext: shared,
        title: "关于 Ca2+ 通道正确的是",
        titleRuns: [{ text: "关于 Ca" }, { text: "2+", superScript: true }, { text: " 通道正确的是" }],
        titleImages: [],
        options: ["A. β1受体"],
        optionItems: [
          {
            label: "A",
            text: "β1受体",
            fullText: "A. β1受体",
            textRuns: [{ text: "β" }, { text: "1", subScript: true }, { text: "受体" }],
            images: []
          }
        ],
        answer: "A：β1受体",
        answerRuns: [{ text: "A：β" }, { text: "1", subScript: true }, { text: "受体" }],
        answerCompact: "A",
        isMyAnswerWrong: false
      },
      {
        number: 2,
        type: "单选题",
        sharedContext: shared,
        title: "第二小题",
        titleImages: [],
        options: ["A. 对"],
        optionItems: [{ label: "A", text: "对", fullText: "A. 对", images: [] }],
        answer: "A：对",
        answerCompact: "A",
        isMyAnswerWrong: true
      }
    ]
  };

  const fullXml = (await readDocxParts(await createDocumentBlob(medWork, { answerMode: "inline" }))).xml;
  assert.match(fullXml, /<w:vertAlign w:val="superscript"\/>/);
  assert.match(fullXml, /<w:vertAlign w:val="subscript"\/>/);
  assert.equal((fullXml.match(/【共用材料】/g) ?? []).length, 1);

  const wrongXml = (
    await readDocxParts(await createDocumentBlob(medWork, { answerMode: "inline", wrongOnly: true }))
  ).xml;
  assert.equal((wrongXml.match(/【共用材料】/g) ?? []).length, 1);
  assert.doesNotMatch(wrongXml, /通道正确的是/);
  assert.match(wrongXml, /第二小题/);
  assert.equal(buildExportFilename(medWork, "inline", true), "药理学病例自测-错题本-含答案.docx");
});

test("buildExportFilename uses documentTitle and mode suffix cleanly", () => {
  assert.equal(buildExportFilename(singleTypeWork, "inline"), "第2次阶段性考试-含答案.docx");
  assert.equal(buildExportFilename(singleTypeWork, "end"), "第2次阶段性考试-文末答案.docx");
  assert.equal(buildExportFilename(singleTypeWork, "none"), "第2次阶段性考试-无答案.docx");
});
