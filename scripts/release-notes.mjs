import { existsSync, readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const version = pkg.version;

function extractVersionNotes(changelogText, targetVersion) {
  const lines = changelogText.replace(/\r\n?/g, "\n").split("\n");
  const startPrefix = `## v${targetVersion}`;
  let capturing = false;
  const collected = [];

  for (const line of lines) {
    if (line.startsWith("## v")) {
      if (capturing) break;
      if (line === startPrefix || line.startsWith(`${startPrefix} `)) {
        capturing = true;
      }
      continue;
    }
    if (capturing) collected.push(line);
  }
  return collected.join("\n").trim();
}

const raw = existsSync("CHANGELOG.md") ? readFileSync("CHANGELOG.md", "utf8") : "";
const body = extractVersionNotes(raw, version) || "常规构建与体验优化更新。";
const footer = [
  "---",
  "### 安装与更新",
  "- **手机端 / 桌面端油猴**：直接点击附件中的 `chaoxing-docx-exporter.user.js` 一键安装/覆盖更新",
  "- **电脑端浏览器扩展**：下载 `.zip` 解压后在 `edge://extensions` 加载或刷新",
  "",
  "> by snowmelt"
].join("\n");

process.stdout.write(`${body}\n\n${footer}\n`);
