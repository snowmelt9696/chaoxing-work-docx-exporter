import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  invertFilteredExportable,
  selectFilteredExportable
} from "../src/batch/batch-controller.js";
import {
  buildFilenameTags,
  getAnswerModeSuffix,
  getListKindMeta,
  normalizeAnswerMode,
  normalizeExportPrefs
} from "../src/shared/export-config.js";
import { escapeHtml, renderRunsToHtml } from "../src/shared/html-utils.js";
import { buildSingleExportOptions } from "../src/shared/single-export-runner.js";

function collectSourceJsFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectSourceJsFiles(full));
    else if (entry.name.endsWith(".js")) out.push(full);
  }
  return out;
}

test("export-config normalizes legacy packModes and formats tags/meta consistently", () => {
  assert.equal(normalizeAnswerMode("end"), "end");
  assert.equal(normalizeAnswerMode("bad"), "inline");

  const fromQuiz = normalizeExportPrefs({ packMode: "quiz", answerMode: "bad", clozeMode: true });
  assert.equal(fromQuiz.packMode, "merged");
  assert.equal(fromQuiz.answerMode, "inline");
  assert.equal(fromQuiz.clozeMode, true);

  const fromClozeHtml = normalizeExportPrefs({ packMode: "cloze" });
  assert.equal(fromClozeHtml.packMode, "merged");

  assert.equal(getAnswerModeSuffix("none"), "无答案");
  assert.equal(buildFilenameTags({ wrongOnly: true, shuffle: true, clozeMode: true }), "-错题本-乱序模拟-挖空速背");
  assert.deepEqual(getListKindMeta("chapter"), { label: "章节目录", noun: "章节", batchNoun: "章节测验" });
});

test("html-utils escapes entities and renders rich runs cleanly", () => {
  assert.equal(escapeHtml('<img src="x">&'), "&lt;img src=&quot;x&quot;&gt;&amp;");
  const html = renderRunsToHtml("", [
    { text: "Ca" },
    { text: "2+", superScript: true },
    { text: " " },
    { text: "不正确的是", highlight: true },
    { text: "\nβ" },
    { text: "1", subScript: true }
  ]);
  assert.equal(html, 'Ca<sup>2+</sup> <span class="hl">不正确的是</span><br>β<sub>1</sub>');
});

test("single-export-runner and batch-controller helpers preserve desktop and userscript parity", () => {
  const desktopOpts = buildSingleExportOptions({
    answerMode: "inline",
    useCorrectMyAnswerFallback: true,
    clozeMode: true
  });
  const userscriptOpts = buildSingleExportOptions({
    answerMode: "inline",
    useFallback: true,
    clozeMode: true
  });
  assert.equal(desktopOpts.useCorrectMyAnswerFallback, true);
  assert.equal(userscriptOpts.useCorrectMyAnswerFallback, true);
  assert.equal(desktopOpts.clozeMode, true);

  const items = [
    { id: "1", title: "药理第1章", exportable: true },
    { id: "2", title: "药理第2章", exportable: true },
    { id: "3", title: "药理未交", exportable: false },
    { id: "4", title: "病理第1章", exportable: true }
  ];
  const selected = new Set(["1"]);
  selectFilteredExportable(items, selected, "药理");
  assert.deepEqual([...selected].sort(), ["1", "2"]);

  invertFilteredExportable(items, selected, "药理");
  assert.deepEqual([...selected], []);
});

test("module dependency graph has zero cycles and respects clean layer boundaries", () => {
  const root = path.resolve("src");
  const files = collectSourceJsFiles(root);
  const graph = new Map();

  for (const file of files) {
    const rel = path.relative(root, file).replace(/\\/g, "/");
    const content = fs.readFileSync(file, "utf8");
    const deps = [];
    for (const match of content.matchAll(/from\s+["'](\.[^"']+)["']/g)) {
      const target = path.relative(root, path.resolve(path.dirname(file), match[1])).replace(/\\/g, "/");
      deps.push(target);
      if (rel.startsWith("batch/")) {
        assert.ok(!target.startsWith("popup/") && !target.startsWith("userscript/"), `Forbidden batch import: ${rel} -> ${target}`);
      }
      if (rel.startsWith("content/")) {
        assert.ok(!target.startsWith("popup/") && !target.startsWith("batch/") && !target.startsWith("userscript/"), `Forbidden content import: ${rel} -> ${target}`);
      }
      if (rel.startsWith("shared/")) {
        assert.ok(!target.startsWith("popup/") && !target.startsWith("batch/") && !target.startsWith("userscript/"), `Forbidden shared import: ${rel} -> ${target}`);
      }
    }
    graph.set(rel, deps);
  }

  const visiting = new Set();
  const visited = new Set();
  const dfs = (node, trail) => {
    if (visiting.has(node)) {
      assert.fail(`Circular import detected: ${[...trail, node].join(" -> ")}`);
    }
    if (visited.has(node)) return;
    visiting.add(node);
    for (const next of graph.get(node) ?? []) dfs(next, [...trail, node]);
    visiting.delete(node);
    visited.add(node);
  };
  for (const node of graph.keys()) dfs(node, []);
});
