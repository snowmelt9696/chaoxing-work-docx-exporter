import assert from "node:assert/strict";
import test from "node:test";
import { formatClozeAnkiText, resolveChoicePayload } from "../src/content/cloze-format.js";
import { highlightQuestionRuns } from "../src/content/highlight-utils.js";
import { auditExportQuality, formatExportQualitySuffix } from "../src/content/quality-audit.js";
import { USERSCRIPT_STYLES } from "../src/userscript/ui-styles.js";

test("auditExportQuality and formatExportQualitySuffix summarize missing answers, tables, images, and warnings", () => {
  const shared = { id: "sc1", tables: [{ rows: [[{ text: "A" }]] }] };
  const audit = auditExportQuality({
    works: [
      {
        stats: { hasEncryptedFont: true },
        questions: [
          { answer: "A", titleTables: [{ rows: [] }], sharedContext: shared },
          { answer: "", isMyAnswerCorrect: false, sharedContext: shared }
        ]
      }
    ],
    answerMode: "inline",
    loadedImageCount: 3,
    failedImageCount: 1,
    removedDuplicates: 2
  });

  assert.equal(audit.missingAnswerCount, 1);
  assert.equal(audit.tableCount, 2);
  assert.equal(audit.hasEncryptedWarning, true);
  const suffix = formatExportQualitySuffix(audit);
  assert.match(suffix, /含 3 张图/);
  assert.match(suffix, /含 2 个表格/);
  assert.match(suffix, /已去重 2 题/);
  assert.match(suffix, /1 题缺答案/);
  assert.match(suffix, /1 张图失败已占位/);
  assert.match(suffix, /含加密字建议抽查/);

  const noAnsAudit = auditExportQuality({ questions: [{ answer: "" }], answerMode: "none" });
  assert.equal(noAnsAudit.missingAnswerCount, 0);
});

test("resolveChoicePayload expands exclusion references and comma/or pairs; Anki cloze escapes double colons", () => {
  const options = [
    { label: "A", text: "氨茶碱" },
    { label: "B", text: "普萘洛尔" },
    { label: "C", text: "沙丁胺醇" },
    { label: "D", text: "异丙托溴铵" },
    { label: "E", text: "除B外均正确" }
  ];
  const expanded = resolveChoicePayload("E", options);
  assert.equal(expanded.text, "氨茶碱；沙丁胺醇；异丙托溴铵");
  assert.match(expanded.note, /除B外均正确/);

  const orPair = resolveChoicePayload("D", [
    { label: "A", text: "青霉素" },
    { label: "B", text: "头孢曲松" },
    { label: "C", text: "万古霉素" },
    { label: "D", text: "A或B均可" }
  ]);
  assert.equal(orPair.text, "青霉素；头孢曲松");

  const anki = formatClozeAnkiText({
    isNegative: false,
    segments: [
      { kind: "text", text: "比例为 " },
      { kind: "cloze", blankIndex: 1, text: "1::2}}" }
    ]
  });
  assert.equal(anki, "比例为 {{c1::1: :2} }}}");
});

test("highlightQuestionRuns highlights expanded clinical exam trap keywords as whole tokens", () => {
  const runs = highlightQuestionRuns("确诊该病的金标准与首选检查及一线药物和绝对禁忌分别为（ ）");
  const highlighted = runs.filter((r) => r.highlight).map((r) => r.text);
  assert.deepEqual(highlighted, ["金标准", "首选检查", "一线药物", "绝对禁忌"]);
});

test("userscript styles include mobile safe-area inset, dynamic viewport height, and focus-visible rings", () => {
  assert.match(USERSCRIPT_STYLES, /86dvh/);
  assert.match(USERSCRIPT_STYLES, /env\(safe-area-inset-bottom/);
  assert.match(USERSCRIPT_STYLES, /focus-visible/);
  assert.match(USERSCRIPT_STYLES, /-webkit-tap-highlight-color:\s*transparent/);
});
