const ALL_ABOVE_PATTERN =
  /^(?:以上|上述|下列)?(?:各项|说法|描述|选项)?(?:都|均|全)(?:是|对|正确|属于|包括|可|可以|有效|符合|存在|需要|有)|^(?:以上|上述)(?:全部|均对|都是|均正确|全对)$/;
const NONE_ABOVE_PATTERN =
  /^(?:以上|上述|下列)?(?:各项|说法|描述|选项)?(?:都|均|全)(?:不是|不对|错误|不正确|不属于|不包括|非|无|不可)|^(?:以上均非|均无|全错|都不是|均不对|均错误)$/;
const PAIR_REF_PATTERN =
  /^([A-J])(?:\s*[和与及、+,，或]\s*([A-J]))+(?:\s*(?:均|都)?(?:对|是|正确|可|可以|有效|属于))?$/i;
const EXCEPT_REF_PATTERN =
  /^(?:以上|上述)?除\s*([A-J](?:\s*[和与及、,，]\s*[A-J])*)\s*(?:以?外)?(?:以上|上述|其余)?(?:均|都|全)?(?:对|是|正确|可|可以|有效|属于)$/i;

function joinOptionRuns(items, sep = "；") {
  if (!items.some((it) => it.textRuns?.length)) return null;
  const out = [];
  items.forEach((it, idx) => {
    if (idx > 0) out.push({ text: sep });
    if (it.textRuns?.length) out.push(...it.textRuns);
    else out.push({ text: String(it.text ?? "") });
  });
  return out;
}

export function resolveChoicePayload(letters, optionItems) {
  const byLabel = new Map((optionItems ?? []).map((it) => [String(it.label ?? "").toUpperCase(), it]));
  const rawPicked = [...letters.toUpperCase()].map((ch) => byLabel.get(ch)).filter(Boolean);
  if (!rawPicked.length) return null;

  if (rawPicked.some((it) => !it.text?.trim() && it.images?.length > 0)) {
    return {
      text: letters.toUpperCase(),
      runs: null,
      keepOptions: true,
      note: "正确选项含图片，已保留原选项以防丢图"
    };
  }

  const picked = rawPicked.filter((it) => it.text?.trim());
  if (!picked.length) return null;

  if (picked.length > 1) {
    return { text: picked.map((it) => it.text.trim()).join("；"), runs: joinOptionRuns(picked), note: "" };
  }
  const solo = picked[0];
  const cleanText = solo.text.trim();
  if (ALL_ABOVE_PATTERN.test(cleanText)) {
    const expanded = (optionItems ?? []).filter(
      (it) => it.label !== solo.label && it.text && !ALL_ABOVE_PATTERN.test(it.text.trim()) && !NONE_ABOVE_PATTERN.test(it.text.trim())
    );
    if (expanded.length >= 2) {
      return {
        text: expanded.map((it) => it.text.trim()).join("；"),
        runs: joinOptionRuns(expanded),
        note: `原选项为「${cleanText}」，已自动展开为全部要点`
      };
    }
  }
  if (NONE_ABOVE_PATTERN.test(cleanText)) {
    const others = (optionItems ?? [])
      .filter((it) => it.label !== solo.label && it.text)
      .map((it) => `${it.label}.${it.text.trim()}`)
      .join("；");
    return { text: "以上均非", runs: null, isNegative: true, note: others ? `原排除项：${others}` : "" };
  }
  const exceptMatch = cleanText.match(EXCEPT_REF_PATTERN);
  if (exceptMatch) {
    const excluded = new Set([solo.label, ...(exceptMatch[1].toUpperCase().match(/[A-J]/g) ?? [])]);
    const kept = (optionItems ?? []).filter(
      (it) => !excluded.has(String(it.label ?? "").toUpperCase()) && it.text && !ALL_ABOVE_PATTERN.test(it.text.trim()) && !NONE_ABOVE_PATTERN.test(it.text.trim())
    );
    if (kept.length >= 2) {
      return {
        text: kept.map((it) => it.text.trim()).join("；"),
        runs: joinOptionRuns(kept),
        note: `原选项为「${cleanText}」，已自动展开`
      };
    }
  }
  if (PAIR_REF_PATTERN.test(cleanText)) {
    const refs = [...new Set(cleanText.toUpperCase().match(/[A-J]/g) ?? [])]
      .map((ch) => byLabel.get(ch))
      .filter((it) => it?.text);
    if (refs.length >= 2) {
      return { text: refs.map((it) => it.text.trim()).join("；"), runs: joinOptionRuns(refs), note: `原选项为「${cleanText}」` };
    }
  }
  return { text: cleanText, runs: solo.textRuns ?? null, note: "" };
}

export function computeBlankUnderscores(answerText) {
  let width = 0;
  for (const ch of String(answerText ?? "")) {
    width += /[^\u0000-\u00ff]/.test(ch) ? 2 : 1;
  }
  const len = Math.max(6, Math.min(18, Math.ceil(width * 0.75) + 2));
  return "_".repeat(len);
}

export function formatClozeMarkdownLine(cloze, answerMode = "inline") {
  const neg = cloze.isNegative ? "`[排除]` " : "";
  const body = cloze.segments
    .map((seg) => {
      if (seg.kind !== "cloze") return seg.text;
      if (answerMode === "inline") return seg.block ? `\n> **【要点】** ${seg.text}` : `**【${seg.text}】**`;
      return seg.block ? "\n> ________________________________" : ` ${computeBlankUnderscores(seg.text)} `;
    })
    .join("");
  const note = cloze.note ? `\n> *注：${cloze.note}*` : "";
  return `**${cloze.number}.** ${neg}${body}${note}`;
}

export function formatClozePlainLine(cloze, answerMode = "inline") {
  const neg = cloze.isNegative ? "[排除] " : "";
  const body = cloze.segments
    .map((seg) => {
      if (seg.kind !== "cloze") return seg.text;
      if (answerMode === "inline") return seg.block ? `\n  【要点】${seg.text}` : `【${seg.text}】`;
      return seg.block ? "\n  ________________" : ` ${computeBlankUnderscores(seg.text)} `;
    })
    .join("");
  const note = cloze.note ? `\n  注：${cloze.note}` : "";
  return `${cloze.number}. ${neg}${body}${note}`;
}

export function formatClozeAnkiText(cloze, escHtmlFn) {
  const esc = escHtmlFn ?? ((s) => String(s ?? ""));
  const prefix = cloze.isNegative ? "<b>[排除]</b> " : "";
  const sentence = cloze.segments
    .map((seg) => {
      if (seg.kind !== "cloze") return esc(seg.text).replace(/\n/g, "<br>");
      const idx = seg.blankIndex || 1;
      const body = esc(seg.text).replace(/\n/g, "<br>").replace(/}}/g, "} }").replace(/::/g, ": :");
      return seg.block ? `<br>{{c${idx}::${body}}}` : `{{c${idx}::${body}}}`;
    })
    .join("");
  return `${prefix}${sentence}`;
}
