import { build } from "esbuild";
import { cp, mkdir, rm } from "node:fs/promises";
import { generateIcons } from "./generate-icons.mjs";

const outdir = "dist";
const isDev = process.env.NODE_ENV === "development";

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
  })
]);
