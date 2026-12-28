import {
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  WidthType
} from "docx";
import { buildMultilineRuns } from "./docx-layout.js";
import {
  BODY_FONT,
  COLORS,
  FONT_SIZES,
  LINE_SPACING,
  NO_BORDER,
  PAGE_HEIGHT,
  PAGE_MARGIN_X,
  PAGE_MARGIN_Y,
  PAGE_WIDTH
} from "./docx-theme.js";

const COMPACT_MARGIN_TWIPS = 720;
const COMPACT_COLUMN_GAP_TWIPS = 420;
const COMPACT_OPTION_FONT_SIZE = 18;
const COMPACT_LINE_SPACING = 276;
const COMPACT_MAX_IMG_WIDTH = 220;
const COMPACT_MAX_IMG_HEIGHT = 180;
const OPTION_MAX_IMG_WIDTH = 360;
const OPTION_MAX_IMG_HEIGHT = 240;

export function getSectionPageProperties(compactLayout = false) {
  const page = {
    size: { width: PAGE_WIDTH, height: PAGE_HEIGHT },
    margin: compactLayout
      ? {
          top: COMPACT_MARGIN_TWIPS,
          right: COMPACT_MARGIN_TWIPS,
          bottom: COMPACT_MARGIN_TWIPS,
          left: COMPACT_MARGIN_TWIPS
        }
      : {
          top: PAGE_MARGIN_Y,
          right: PAGE_MARGIN_X,
          bottom: PAGE_MARGIN_Y,
          left: PAGE_MARGIN_X
        }
  };
  if (!compactLayout) return { page };
  return {
    page,
    column: { count: 2, space: COMPACT_COLUMN_GAP_TWIPS, equalWidth: true }
  };
}

export function scaleImageForLayout(resolved, compactLayout = false, isOption = false) {
  if (!resolved) return { width: 240, height: 160 };
  const maxW = compactLayout ? COMPACT_MAX_IMG_WIDTH : isOption ? OPTION_MAX_IMG_WIDTH : 480;
  const maxH = compactLayout ? COMPACT_MAX_IMG_HEIGHT : isOption ? OPTION_MAX_IMG_HEIGHT : 320;
  const ratio = Math.min(maxW / resolved.width, maxH / resolved.height, 1);
  return {
    width: Math.max(24, Math.round(resolved.width * ratio)),
    height: Math.max(24, Math.round(resolved.height * ratio))
  };
}

function createCompactOptionCell(item, colWidthPct) {
  const fontSize = COMPACT_OPTION_FONT_SIZE;
  const children = item
    ? [
        new TextRun({
          text: item.text ? `${item.label}. ` : `${item.label}.`,
          font: BODY_FONT,
          size: fontSize,
          bold: true,
          color: COLORS.inkAccent
        }),
        ...(item.text
          ? buildMultilineRuns(
              item.text,
              { size: fontSize, color: COLORS.inkOption },
              item.textRuns ?? null
            )
          : [])
      ]
    : [];

  return new TableCell({
    width: { size: colWidthPct, type: WidthType.PERCENTAGE },
    margins: { top: 20, bottom: 20, left: 60, right: 60 },
    borders: { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER },
    children: [
      new Paragraph({
        spacing: { after: 0, line: COMPACT_LINE_SPACING },
        children
      })
    ]
  });
}

export function createOptionGridTable(optionItems, columns = 2) {
  const colWidthPct = Math.floor(100 / columns);
  const rows = [];
  for (let i = 0; i < optionItems.length; i += columns) {
    const cells = Array.from({ length: columns }, (_, idx) =>
      createCompactOptionCell(optionItems[i + idx] ?? null, colWidthPct)
    );
    rows.push(new TableRow({ children: cells }));
  }

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: {
      top: NO_BORDER,
      bottom: NO_BORDER,
      left: NO_BORDER,
      right: NO_BORDER,
      insideHorizontal: NO_BORDER,
      insideVertical: NO_BORDER
    },
    rows
  });
}

export function getLayoutMetrics(compactLayout = false) {
  return compactLayout
    ? {
        titleSize: 19,
        optionSize: COMPACT_OPTION_FONT_SIZE,
        lineSpacing: COMPACT_LINE_SPACING,
        questionGap: 90,
        titleAfter: 30,
        optionAfter: 20
      }
    : {
        titleSize: FONT_SIZES.title,
        optionSize: FONT_SIZES.option,
        lineSpacing: LINE_SPACING,
        questionGap: 200,
        titleAfter: 70,
        optionAfter: 44
      };
}
