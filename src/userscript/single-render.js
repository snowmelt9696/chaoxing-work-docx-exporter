export function el(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function createSegmented({ items, currentValue, onChange, cols = 3 }) {
  const colClass = cols === 2 ? " cx-seg-2" : cols === 5 ? " cx-seg-5" : "";
  const wrap = el("div", `cx-seg${colClass}`);
  for (const item of items) {
    const btn = el("button", "", item.label);
    btn.type = "button";
    btn.setAttribute("aria-checked", String(item.value === currentValue));
    btn.addEventListener("click", () => onChange(item.value));
    wrap.append(btn);
  }
  return wrap;
}

export function createCheckbox({ labelText, checked, disabled, onChange }) {
  const label = el("label", "cx-check");
  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = checked;
  input.disabled = disabled;
  input.addEventListener("change", () => onChange(input.checked));
  label.append(input, el("span", "", labelText));
  return label;
}

export function createSheetHeader(titleText, subText, onClose) {
  const head = el("div", "cx-head");
  const textBox = el("div");
  textBox.append(el("h2", "cx-title", titleText), el("p", "cx-sub", subText));
  const closeBtn = el("button", "cx-close", "×");
  closeBtn.type = "button";
  closeBtn.addEventListener("click", onClose);
  head.append(textBox, closeBtn);
  return head;
}

export function renderSingleSheet({ container, work, state, handlers }) {
  container.dataset.view = "single";
  container.innerHTML = "";
  const { stats } = work;
  const typeText = stats.distinctTypes
    .map((t) => `${t.replace(/题$/, "")} ${stats.typeCounts[t]}`)
    .join(" / ");
  const sub = `共 ${stats.total} 题（${typeText}）· 标准答案 ${stats.withStandardAnswer}/${stats.total}`;
  const head = createSheetHeader(work.documentTitle, sub, handlers.onClose);

  const card = el("div", "cx-card");
  card.append(
    el("span", "cx-label", "答案排版"),
    createSegmented({
      items: [
        { value: "inline", label: "紧跟题后" },
        { value: "end", label: "附在文末" },
        { value: "none", label: "不含答案" }
      ],
      currentValue: state.answerMode,
      onChange: handlers.onModeChange
    })
  );

  if (stats.distinctTypes.length > 1 && state.selectedTypes) {
    card.append(el("span", "cx-label", "题型筛选"));
    const chips = el("div", "cx-type-chips");
    for (const type of stats.distinctTypes) {
      const chip = el("button", "cx-type-chip", `${type.replace(/题$/, "")} ${stats.typeCounts[type]}`);
      chip.type = "button";
      chip.disabled = state.running;
      chip.setAttribute("aria-pressed", String(state.selectedTypes.has(type)));
      chip.addEventListener("click", () => handlers.onToggleType?.(type));
      chips.append(chip);
    }
    card.append(chips);
  }

  if (state.answerMode !== "none" && stats.withStandardAnswer < stats.total) {
    card.append(
      createCheckbox({
        labelText: `跳过无答案题目（本页 ${stats.total - stats.withStandardAnswer} 题暂无答案）`,
        checked: Boolean(state.skipNoAnswer),
        disabled: state.running,
        onChange: (val) => handlers.onSkipNoAnswerChange?.(val)
      })
    );
  }
  if (state.answerMode !== "none" && stats.withCorrectMyAnswerFallback > 0) {
    card.append(
      createCheckbox({
        labelText: `采用已答对的我的答案（${stats.withCorrectMyAnswerFallback} 题）`,
        checked: state.useFallback,
        disabled: state.running,
        onChange: handlers.onFallbackChange
      })
    );
  }
  if (stats.wrongCount > 0) {
    card.append(
      createCheckbox({
        labelText: `仅导出错题（${stats.wrongCount} 题）`,
        checked: state.wrongOnly,
        disabled: state.running,
        onChange: handlers.onWrongOnlyChange
      })
    );
  }
  if (stats.total > 1) {
    card.append(
      createCheckbox({
        labelText: "随机打乱题序（模拟测验）",
        checked: Boolean(state.shuffle),
        disabled: state.running,
        onChange: (val) => handlers.onShuffleChange?.(val)
      })
    );
  }
  card.append(
    createCheckbox({
      labelText: "高亮医学题眼词（不属于/错误/首选）",
      checked: Boolean(state.highlightKeywords),
      disabled: state.running,
      onChange: (val) => handlers.onHighlightChange?.(val)
    }),
    createCheckbox({
      labelText: "省纸紧凑排版（双栏 + 短选项横排）",
      checked: Boolean(state.compactLayout),
      disabled: state.running,
      onChange: (val) => handlers.onCompactChange?.(val)
    }),
    createCheckbox({
      labelText: "挖空速背句（选择题转考点挖空）",
      checked: Boolean(state.clozeMode),
      disabled: state.running,
      onChange: (val) => handlers.onClozeChange?.(val)
    })
  );
  if (state.answerMode !== "none") {
    card.append(
      createCheckbox({
        labelText: "答案仅显示选项字母（仅 A/B/C/D，不附带正文）",
        checked: Boolean(state.answerLettersOnly),
        disabled: state.running,
        onChange: (val) => handlers.onLettersOnlyChange?.(val)
      })
    );
  }

  const actions = el("div", "cx-actions");
  const exportBtn = el("button", "cx-btn", state.running ? "正在处理…" : "导出 DOCX");
  exportBtn.type = "button";
  exportBtn.disabled = state.running;
  exportBtn.addEventListener("click", handlers.onExport);
  actions.append(exportBtn);

  const quickRow = el("div", "cx-quick-row");
  for (const item of [
    { kind: "copy", label: "复制文本" },
    { kind: "markdown", label: "Markdown" },
    { kind: "anki", label: "Anki 卡片" },
    { kind: "print", label: "打印/PDF" }
  ]) {
    const btn = el("button", "cx-quick-btn", item.label);
    btn.type = "button";
    btn.disabled = state.running;
    btn.addEventListener("click", () => handlers.onQuickExport?.(item.kind));
    quickRow.append(btn);
  }

  const nodes = [head];
  if (stats.hasEncryptedFont) {
    nodes.push(el("div", "cx-warn", "检测到学习通加密字体，部分汉字导出后可能出现乱码。"));
  }
  nodes.push(
    card,
    el("p", `cx-status${state.statusIsError ? " err" : ""}`, state.statusText),
    actions,
    quickRow,
    el("div", "cx-credit", "by snowmelt")
  );
  container.append(...nodes);
}
