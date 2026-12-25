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
// @grant        GM_unregisterMenuCommand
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

// 兼容油猴沙盒（Proxy window 导致 jszip 内置 setimmediate 的 event.source === window 恒为 false 而永久卡死）
const SAFE_IMMEDIATE_SHIM = `(function(){var q=0,b=0,t=Object.create(null);function r(i){var e=t[i];if(!e)return;delete t[i];e.f.apply(void 0,e.a)}function si(f){var i=++q,a=Array.prototype.slice.call(arguments,1);t[i]={f:f,a:a};if(++b<25&&typeof Promise==="function"){Promise.resolve().then(function(){r(i)})}else{b=0;setTimeout(function(){r(i)},0)}return i}function ci(i){delete t[i]}var g=[];if(typeof globalThis!=="undefined")g.push(globalThis);if(typeof self!=="undefined")g.push(self);if(typeof window!=="undefined")g.push(window);for(var k=0;k<g.length;k++){try{g[k].setImmediate=si;g[k].clearImmediate=ci}catch(_){}}})();\n`;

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
    banner: { js: SAFE_IMMEDIATE_SHIM },
    bundle: true,
    entryPoints: ["src/popup/popup.js"],
    format: "iife",
    minify: !isDev,
    outfile: `${outdir}/popup/popup.js`,
    sourcemap: isDev,
    target: ["chrome120"]
  }),
  build({
    banner: { js: SAFE_IMMEDIATE_SHIM },
    bundle: true,
    entryPoints: ["src/batch/batch.js"],
    format: "iife",
    minify: !isDev,
    outfile: `${outdir}/batch/batch.js`,
    sourcemap: isDev,
    target: ["chrome120"]
  }),
  build({
    banner: { js: `${USERSCRIPT_BANNER}\n${SAFE_IMMEDIATE_SHIM}` },
    bundle: true,
    entryPoints: ["src/userscript/index.js"],
    format: "iife",
    minify: !isDev,
    outfile: `${outdir}/chaoxing-docx-exporter.user.js`,
    sourcemap: false,
    target: ["chrome120"]
  })
]);
