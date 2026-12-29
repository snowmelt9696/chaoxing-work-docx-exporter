import { renderRunsToHtml } from "../shared/html-utils.js";
import { extractRichRuns, extractVisibleText } from "./text-utils.js";

const MAX_TABLE_ROWS = 30;
const MAX_TABLE_COLS = 12;
const DIRECT_ROW_SELECTOR = ":scope > tr, :scope > thead > tr, :scope > tbody > tr, :scope > tfoot > tr";

function isDataTable(table) {
  if (table.closest(".mark_answer, .mark_key, .analysisDiv, .aiAssistant")) return false;
  if (table.querySelector(".questionLi, .TiMu, .mark_letter")) return false;
  const rows = [...table.querySelectorAll(DIRECT_ROW_SELECTOR)];
  if (!rows.length) return false;
  const cellCount = rows.reduce((sum, tr) => sum + tr.querySelectorAll(":scope > th, :scope > td").length, 0);
  return cellCount >= 2;
}

export function extractNodeTables(node) {
  if (!node?.querySelector) return [];
  const candidates = [...node.querySelectorAll("table")];
  const topTables = candidates.filter(
    (t) => isDataTable(t) && !candidates.some((other) => other !== t && other.contains(t))
  );
  const tables = [];

  for (const table of topTables) {
    const trNodes = [...table.querySelectorAll(DIRECT_ROW_SELECTOR)].slice(0, MAX_TABLE_ROWS);
    const rows = [];
    for (let r = 0; r < trNodes.length; r += 1) {
      const tr = trNodes[r];
      const cellNodes = [...tr.querySelectorAll(":scope > th, :scope > td")].slice(0, MAX_TABLE_COLS);
      if (!cellNodes.length) continue;
      const isHeader =
        r === 0 && (Boolean(tr.closest("thead")) || cellNodes.every((c) => c.tagName === "TH"));
      const cells = cellNodes.map((cell) => {
        const text = extractVisibleText(cell);
        const runs = extractRichRuns(cell);
        const rawSpan = Number.parseInt(cell.getAttribute("colspan") || "1", 10);
        const colSpan = Number.isFinite(rawSpan) && rawSpan > 1 ? Math.min(rawSpan, MAX_TABLE_COLS) : 1;
        return { text, ...(runs?.length ? { runs } : {}), ...(colSpan > 1 ? { colSpan } : {}) };
      });
      if (cells.some((c) => c.text)) rows.push({ isHeader, cells });
    }
    if (rows.length > 0) tables.push({ rows });
  }
  return tables;
}

export function renderTableToHtml(table) {
  if (!table?.rows?.length) return "";
  const trHtml = table.rows
    .map((row) => {
      const tag = row.isHeader ? "th" : "td";
      const cells = row.cells
        .map((cell) => {
          const spanAttr = cell.colSpan > 1 ? ` colspan="${cell.colSpan}"` : "";
          return `<${tag}${spanAttr}>${renderRunsToHtml(cell.text, cell.runs)}</${tag}>`;
        })
        .join("");
      return `<tr>${cells}</tr>`;
    })
    .join("");
  return `<table class="q-table">${trHtml}</table>`;
}

export function renderTableToMarkdown(table) {
  if (!table?.rows?.length) return "";
  const expandRow = (row) =>
    row.cells.flatMap((cell) => [cell, ...Array.from({ length: Math.max(0, (cell.colSpan || 1) - 1) }, () => ({ text: "" }))]);
  const expandedRows = table.rows.map(expandRow);
  const colCount = Math.max(...expandedRows.map((r) => r.length));
  if (colCount <= 0) return "";
  const formatCell = (cell) =>
    String(cell?.text ?? "")
      .replace(/\|/g, "\\|")
      .replace(/\n/g, "<br>");
  const formatRow = (cells) => {
    const padded = Array.from({ length: colCount }, (_, i) => formatCell(cells[i]));
    return `| ${padded.join(" | ")} |`;
  };
  const lines = [formatRow(expandedRows[0]), `| ${Array.from({ length: colCount }, () => "---").join(" | ")} |`];
  for (let i = 1; i < expandedRows.length; i += 1) {
    lines.push(formatRow(expandedRows[i]));
  }
  return lines.join("\n");
}

export function renderTablesToHtml(tables) {
  return (tables ?? []).map((t) => renderTableToHtml(t)).filter(Boolean).join("");
}
