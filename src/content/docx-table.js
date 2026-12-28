import {
  BorderStyle,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  WidthType
} from "docx";
import { buildMultilineRuns } from "./docx-layout.js";
import { COLORS, FONT_SIZES, INDENTS, LINE_SPACING } from "./docx-theme.js";

const CELL_BORDER = { style: BorderStyle.SINGLE, size: 4, color: COLORS.ruleLight };
const TABLE_BORDERS = {
  top: CELL_BORDER,
  bottom: CELL_BORDER,
  left: CELL_BORDER,
  right: CELL_BORDER,
  insideHorizontal: CELL_BORDER,
  insideVertical: CELL_BORDER
};

export function createDataTableBlock(tableData, { compactLayout = false } = {}) {
  const rows = tableData?.rows ?? [];
  if (!rows.length) return null;
  const colCount = Math.max(1, ...rows.map((r) => r.cells.length));
  const colPct = Math.floor(100 / colCount);
  const fontSize = compactLayout ? 17 : FONT_SIZES.answer;
  const lineSpacing = compactLayout ? 260 : LINE_SPACING;

  const tableRows = rows.map((row) => {
    const cells = Array.from({ length: colCount }, (_, idx) => {
      const cell = row.cells[idx] ?? { text: "" };
      return new TableCell({
        width: { size: colPct, type: WidthType.PERCENTAGE },
        margins: { top: 60, bottom: 60, left: 90, right: 90 },
        shading: row.isHeader
          ? { type: ShadingType.CLEAR, color: "auto", fill: "F1F5F9" }
          : undefined,
        children: [
          new Paragraph({
            spacing: { after: 0, line: lineSpacing },
            children: buildMultilineRuns(
              cell.text,
              {
                size: fontSize,
                bold: Boolean(row.isHeader),
                color: row.isHeader ? COLORS.inkAccent : COLORS.inkPrimary
              },
              cell.runs ?? null
            )
          })
        ]
      });
    });
    return new TableRow({ children: cells, tableHeader: Boolean(row.isHeader), cantSplit: true });
  });

  return new Table({
    width: { size: 96, type: WidthType.PERCENTAGE },
    indent: { size: INDENTS.answerLeft, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    borders: TABLE_BORDERS,
    rows: tableRows
  });
}
