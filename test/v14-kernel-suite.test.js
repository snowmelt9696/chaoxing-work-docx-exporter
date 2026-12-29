import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import JSZip from "jszip";
import { createBatchZipBlob } from "../src/batch/batch-docx.js";
import { putImageCacheEntry } from "../src/batch/batch-export-runner.js";
import { extractWork } from "../src/content/extractor.js";
import { detectImageTypeFromBytes, readImageDimensions, readWebpDimensions } from "../src/content/image-dimensions.js";
import { latexToReadableText } from "../src/content/math-utils.js";
import { extractVisibleText } from "../src/content/text-utils.js";
import { pruneExpiredCheckpoints, restoreWorkCheckpoints, saveWorkCheckpoint } from "../src/shared/batch-checkpoint.js";

function makeWebpHeader(chunkTag, len = 32) {
  const buf = new Uint8Array(len);
  buf.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  buf.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  for (let i = 0; i < 4; i += 1) buf[12 + i] = chunkTag.charCodeAt(i);
  return buf;
}

test("WebP offline binary dimension parser supports VP8X, VP8L, and VP8 lossy chunks", () => {
  const vp8x = makeWebpHeader("VP8X", 30);
  const wX = 1200 - 1;
  const hX = 800 - 1;
  vp8x[24] = wX & 0xff; vp8x[25] = (wX >> 8) & 0xff; vp8x[26] = (wX >> 16) & 0xff;
  vp8x[27] = hX & 0xff; vp8x[28] = (hX >> 8) & 0xff; vp8x[29] = (hX >> 16) & 0xff;
  assert.equal(detectImageTypeFromBytes(vp8x), "webp");
  assert.deepEqual(readImageDimensions(vp8x, "webp"), { width: 1200, height: 800 });

  const vp8l = makeWebpHeader("VP8L", 26);
  vp8l[20] = 0x2f;
  const bits = ((640 - 1) & 0x3fff) | (((480 - 1) & 0x3fff) << 14);
  vp8l[21] = bits & 0xff; vp8l[22] = (bits >>> 8) & 0xff; vp8l[23] = (bits >>> 16) & 0xff; vp8l[24] = (bits >>> 24) & 0xff;
  assert.deepEqual(readWebpDimensions(vp8l), { width: 640, height: 480 });

  const vp8 = makeWebpHeader("VP8 ", 30);
  vp8[23] = 0x9d; vp8[24] = 0x01; vp8[25] = 0x2a;
  vp8[26] = 320 & 0xff; vp8[27] = (320 >> 8) & 0xff;
  vp8[28] = 240 & 0xff; vp8[29] = (240 >> 8) & 0xff;
  assert.deepEqual(readWebpDimensions(vp8), { width: 320, height: 240 });
});

test("image cache eviction releases cached _dataUrl and STORE ZIP produces valid docx archive", async () => {
  const cache = new Map();
  const entry1 = { data: new Uint8Array([1, 2, 3]), type: "png", _dataUrl: "data:image/png;base64,AQID" };
  const entry2 = { data: new Uint8Array([4, 5, 6]), type: "png", _dataUrl: "data:image/png;base64,BAUG" };
  putImageCacheEntry(cache, "a", entry1, 1);
  putImageCacheEntry(cache, "b", entry2, 1);
  assert.equal(cache.has("a"), false);
  assert.equal("_dataUrl" in entry1, false);

  const zipBlob = await createBatchZipBlob(
    [{ documentTitle: "测验1", questions: [{ number: 1, type: "单选题", title: "测试题", optionItems: [], options: [], titleImages: [], answer: "A", answerCompact: "A" }] }],
    { answerMode: "inline" }
  );
  const zip = await JSZip.loadAsync(Buffer.from(await zipBlob.arrayBuffer()));
  assert.equal(Object.keys(zip.files).length, 1);
});

test("batch checkpoint persists works, restores across reloads, prunes TTL, and recovers from quota error", () => {
  const store = new Map();
  let failOnce = false;
  const mockStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => {
      if (failOnce && k.startsWith("cx_ckpt_v1_w_")) {
        failOnce = false;
        throw new Error("QuotaExceededError");
      }
      store.set(k, String(v));
    },
    removeItem: (k) => store.delete(k)
  };
  const mkWork = (title) => ({ documentTitle: title, questions: [{ number: 1, title }], stats: { total: 1 } });

  assert.equal(saveWorkCheckpoint("chapter", "ch-1", mkWork("第一章"), { storage: mockStorage, now: 1000 }), true);
  assert.equal(saveWorkCheckpoint("chapter", "ch-2", mkWork("第二章"), { storage: mockStorage, now: 2000 }), true);

  const restored = restoreWorkCheckpoints("chapter", [{ id: "ch-1" }, { id: "ch-2" }, { id: "ch-3" }], {
    storage: mockStorage,
    now: 5000,
    ttlMs: 10_000
  });
  assert.equal(restored.size, 2);
  assert.equal(restored.get("ch-1").documentTitle, "第一章");

  // 模拟 QuotaExceededError 时自动淘汰最旧项并重试写入成功
  failOnce = true;
  assert.equal(saveWorkCheckpoint("chapter", "ch-3", mkWork("第三章"), { storage: mockStorage, now: 6000 }), true);

  // 超时 TTL 自动清理
  const pruned = pruneExpiredCheckpoints({ storage: mockStorage, now: 50_000, ttlMs: 10_000 });
  assert.ok(pruned >= 1);
  assert.equal(restoreWorkCheckpoints("chapter", [{ id: "ch-3" }], { storage: mockStorage, now: 50_000, ttlMs: 10_000 }).size, 0);
});

test("medical LaTeX/KaTeX/MathJax formulas convert to readable Unicode without duplication", () => {
  assert.equal(latexToReadableText("t_{1/2} = \\frac{0.693}{k}"), "t₁/₂ = 0.693/k");
  assert.equal(latexToReadableText("\\text{Ca}^{2+} + \\text{HCO}_3^- \\rightleftharpoons \\text{CaCO}_3"), "Ca²⁺ + HCO₃⁻ ⇌ CaCO₃");
  assert.equal(latexToReadableText("\\alpha\\text{受体}, \\Delta G \\leq 0, 37^\\circ\\text{C}"), "α受体, ΔG ≤ 0, 37°C");
  assert.equal(latexToReadableText("\\sqrt{x^2 + 1}"), "√(x² + 1)");

  const dom = new JSDOM(`<!doctype html><html><body>
    <div class="questionLi">
      <div class="mark_name">1. (单选题) 半衰期公式为
        <span class="katex">
          <span class="katex-mathml"><math><semantics><annotation encoding="application/x-tex">t_{1/2} = \\frac{0.693 \\times V_d}{Cl}</annotation></semantics></math></span>
          <span class="katex-html">t 1 2 0.693 V d Cl</span>
        </span>，酸碱公式
        <span class="MathJax">pH=pKa</span><script type="math/tex">\\text{pH} = \\text{p}K_a + \\lg\\frac{[\\text{HCO}_3^-]}{[\\text{H}_2\\text{CO}_3]}</script>，费用 $100 或 \\(10^{-3}\\) mol/L。
      </div>
      <ul class="mark_letter"><li>A. 正确</li><li>B. 错误</li></ul>
      <div class="mark_answer"><span class="rightAnswerContent">A</span></div>
    </div>
  </body></html>`);

  const titleText = extractVisibleText(dom.window.document.querySelector(".mark_name"));
  assert.match(titleText, /t₁\/₂ = \(0\.693 × V_d\)\/Cl/);
  assert.match(titleText, /pH = pKₐ \+ lg\[HCO₃⁻\]\/\[H₂CO₃\]/);
  assert.match(titleText, /\$100/);
  assert.match(titleText, /10⁻³ mol\/L/);
  assert.equal(titleText.includes("t 1 2 0.693"), false);

  const work = extractWork(dom.window.document);
  assert.equal(work.questions.length, 1);
  assert.match(work.questions[0].title, /t₁\/₂/);
});
