import { BorderStyle } from "docx";

export const PAGE_WIDTH = 11906;
export const PAGE_HEIGHT = 16838;
export const PAGE_MARGIN_Y = 1300;
export const PAGE_MARGIN_X = 1360;
export const QUESTION_GAP_AFTER = 220;
export const TITLE_AFTER_SPACING = 90;
export const OPTION_AFTER_SPACING = 50;
export const IMAGE_INDENT = 420;
export const LINE_SPACING = 340;

export const BODY_FONT = {
  eastAsia: "SimSun",
  ascii: "Times New Roman",
  hAnsi: "Times New Roman",
  cs: "Times New Roman"
};

export const HEADING_FONT = {
  eastAsia: "Microsoft YaHei",
  ascii: "Calibri",
  hAnsi: "Calibri",
  cs: "Calibri"
};

export const FONT_SIZES = {
  title: 24,
  option: 23,
  answer: 22,
  section: 26,
  footer: 18
};

export const INDENTS = {
  titleHanging: 420,
  optionLeft: 780,
  optionHanging: 360,
  answerLeft: 420
};

export const COLORS = {
  inkPrimary: "1F2937",
  inkOption: "27272A",
  inkAccent: "1E3A5F",
  inkAnswer: "166534",
  inkFallback: "1D4ED8",
  inkMuted: "6B7280",
  ruleLight: "CBD5E1",
  ruleSubtle: "E5E7EB",
  answerBorder: "1D6F42",
  answerFill: "F4F8F6",
  fallbackBorder: "2563EB",
  fallbackFill: "EFF6FF"
};

export const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: "auto" };
export const CHINESE_NUMERALS = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
