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
  const rowSpanSum = (row) => row.cells.reduce((sum, c) => sum + Math.max(1, c?.colSpan || 1), 0);
  const colCount = Math.max(1, ...rows.map(rowSpanSum));
  const colPct = Math.floor(100 / colCount);
  const fontSize = compactLayout ? 17 : FONT_SIZES.answer;
  const lineSpacing = compactLayout ? 260 : LINE_SPACING;

  const tableRows = rows.map((row) => {
    let usedCols = 0;
    const cells = row.cells.map((cell) => {
      const span = Math.min(Math.max(1, cell?.colSpan || 1), Math.max(1, colCount - usedCols));
      usedCols += span;
      return new TableCell({
        ...(span > 1 ? { columnSpan: span } : {}),
        width: { size: colPct * span, type: WidthType.PERCENTAGE },
        margins: { top: 60, bottom: 60, left: 90, right: 90 },
        shading: row.isHeader
          ? { type: ShadingType.CLEAR, color: "auto", fill: "F1F5F9" }
          : undefined,
        children: [
          new Paragraph({
            spacing: { after: 0, line: lineSpacing },
            children: buildMultilineRuns(
              cell?.text ?? "",
              {
                size: fontSize,
                bold: Boolean(row.isHeader),
                color: row.isHeader ? COLORS.inkAccent : COLORS.inkPrimary
              },
              cell?.runs ?? null
            )
          })
        ]
      });
    });
    while (usedCols < colCount) {
      usedCols += 1;
      cells.push(
        new TableCell({
          width: { size: colPct, type: WidthType.PERCENTAGE },
          margins: { top: 60, bottom: 60, left: 90, right: 90 },
          children: [new Paragraph({ spacing: { after: 0, line: lineSpacing }, children: [] })]
        })
      );
    }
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
