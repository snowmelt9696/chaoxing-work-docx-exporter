import { build } from "esbuild";
import { cp, mkdir, readFile, rm } from "node:fs/promises";
import { generateIcons } from "./generate-icons.mjs";

const outdir = "dist";
const isDev = process.env.NODE_ENV === "development";
const manifest = JSON.parse(await readFile("src/manifest.json", "utf8"));

const RELEASE_DOWNLOAD_URL =
  "https://github.com/snowmelt9696/chaoxing-work-docx-exporter/releases/latest/download/chaoxing-docx-exporter.user.js";

const USERSCRIPT_BANNER = `// ==UserScript==
// @name         学习通题库 DOCX 导出（单页 + 批量）
// @namespace    https://github.com/snowmelt9696/chaoxing-work-docx-exporter
// @version      ${manifest.version}
// @description  支持手机端 Edge / Safari 油猴及桌面端，一键导出学习通单页或整门课作业/考试为考卷风 DOCX 或 ZIP（含图片、上下标与斜体下划线）
// @author       ${manifest.author || "snowmelt"}
// @match        https://*.chaoxing.com/*
// @match        http://*.chaoxing.com/*
// @downloadURL  ${RELEASE_DOWNLOAD_URL}
// @updateURL    ${RELEASE_DOWNLOAD_URL}
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @connect      *.chaoxing.com
// @run-at       document-idle
// ==/UserScript==
`;

await rm(outdir, { force: true, recursive: true });
await mkdir(`${outdir}/popup`, { recursive: true });
await mkdir(`${outdir}/batch`, { recursive: true });
await cp("src/manifest.json", `${outdir}/manifest.json`);
await generateIcons(`${outdir}/icons`);
await cp("src/popup/popup.html", `${outdir}/popup/popup.html`);
await cp("src/popup/popup.css", `${outdir}/popup/popup.css`);
await cp("src/batch/batch.html", `${outdir}/batch/batch.html`);
await cp("src/batch/batch.css", `${outdir}/batch/batch.css`);

await Promise.all([
  build({
    bundle: true,
    entryPoints: ["src/content/index.js"],
    format: "iife",
    minify: !isDev,
    outfile: `${outdir}/extractor-frame.js`,
    sourcemap: isDev,
    target: ["chrome120"]
  }),
  build({
    bundle: true,
    entryPoints: ["src/popup/popup.js"],
    format: "iife",
    minify: !isDev,
    outfile: `${outdir}/popup/popup.js`,
    sourcemap: isDev,
    target: ["chrome120"]
  }),
  build({
    bundle: true,
    entryPoints: ["src/batch/batch.js"],
    format: "iife",
    minify: !isDev,
    outfile: `${outdir}/batch/batch.js`,
    sourcemap: isDev,
    target: ["chrome120"]
  }),
  build({
    banner: { js: USERSCRIPT_BANNER },
    bundle: true,
    entryPoints: ["src/userscript/index.js"],
    format: "iife",
    minify: !isDev,
    outfile: `${outdir}/chaoxing-docx-exporter.user.js`,
    sourcemap: false,
    target: ["chrome120"]
  })
]);
