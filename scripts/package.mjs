import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import JSZip from "jszip";

const distDir = "dist";
const manifest = JSON.parse(await readFile(`${distDir}/manifest.json`, "utf8"));
const zipName = `chaoxing-work-docx-exporter-v${manifest.version}.zip`;

const EXCLUDED_FILES = new Set([zipName, "chaoxing-docx-exporter.user.js"]);

async function collectFiles(dir, acc = []) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      await collectFiles(fullPath, acc);
    } else if (!EXCLUDED_FILES.has(entry.name) && !entry.name.endsWith(".zip") && !entry.name.endsWith(".user.js")) {
      acc.push(fullPath);
    }
  }
  return acc;
}

const files = await collectFiles(distDir);
const zip = new JSZip();
for (const filePath of files) {
  const rel = relative(distDir, filePath).replaceAll("\\", "/");
  zip.file(rel, await readFile(filePath));
}

const outBuffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
await writeFile(`${distDir}/${zipName}`, outBuffer);
console.log(`Packaged ${files.length} files -> ${distDir}/${zipName} (${outBuffer.length} bytes)`);
