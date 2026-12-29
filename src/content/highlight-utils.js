// 医学/学习通高频易错题眼词（按最长词优先，防止子串割裂）
const KEYWORD_BODY =
  "不正确的是|不正确的有|错误的是|错误的有|不属于|不包括|不用于|不宜用于|禁用于|禁忌证|绝对禁忌|相对禁忌|首选药物|首选治疗|首选检查|一线药物|最具特异性|最有价值|金标准|特征性|最常见|最主要|最有效|最敏感|最特异|最严重|最典型|最重要|最关键|不可逆|不正确|无关|除外|禁忌|慎用|错误|不对|不宜|不能|不会|不是|首选|唯一";
const KEYWORD_PATTERN = new RegExp(`(${KEYWORD_BODY})`, "g");
const KEYWORD_EXACT_PATTERN = new RegExp(`^(?:${KEYWORD_BODY})$`);

const FULLWIDTH_PATTERN = /[^\u0000-\u00ff]/;

export function highlightQuestionRuns(text, runs = null) {
  const sourceRuns = runs?.length ? runs : [{ text: String(text ?? "") }];
  const output = [];

  for (const seg of sourceRuns) {
    const raw = String(seg.text ?? "");
    if (!raw) continue;
    const parts = raw.split(KEYWORD_PATTERN);
    for (const part of parts) {
      if (!part) continue;
      const isKeyword = KEYWORD_EXACT_PATTERN.test(part);
      output.push(isKeyword ? { ...seg, text: part, highlight: true } : { ...seg, text: part });
    }
  }
  return output;
}

function measureVisualWidth(text) {
  let width = 0;
  for (const ch of String(text ?? "")) {
    width += FULLWIDTH_PATTERN.test(ch) ? 2 : 1;
  }
  return width;
}

export function computeOptionColumns(optionItems, { compactLayout = false } = {}) {
  const list = optionItems ?? [];
  if (!compactLayout || list.length < 2 || list.length > 6) return 1;
  for (const item of list) {
    if (item.images?.length) return 1;
    const body = String(item.text ?? item.fullText ?? "");
    if (body.includes("\n")) return 1;
  }
  const maxWidth = list.reduce(
    (max, item) => Math.max(max, measureVisualWidth(item.text ?? item.fullText ?? "") + 3),
    0
  );
  // 双栏考卷每栏可用宽度约 16-20 视觉单位，<= 18 适合 2 列横排
  return maxWidth <= 18 ? 2 : 1;
}
