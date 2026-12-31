import { countActiveSingleMore } from "../shared/export-config.js";
import { countSingleFilteredQuestions } from "../shared/single-export-runner.js";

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

export function createCheckbox({ labelText, title = "", checked, disabled, onChange }) {
  const label = el("label", `cx-pill${checked ? " on" : ""}${disabled ? " off" : ""}`);
  if (title) label.title = title;
  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = checked;
  input.disabled = disabled;
  input.addEventListener("change", () => onChange(input.checked));
  label.append(input, el("span", "", labelText));
  return label;
}

export function createMoreDrawer({ title, activeCount, open, onToggle, children }) {
  const details = document.createElement("details");
  details.className = "cx-more";
  details.open = Boolean(open);
  const summary = document.createElement("summary");
  const meta = el("span", "cx-more-meta");
  if (activeCount > 0) meta.append(el("span", "cx-more-badge", `已开 ${activeCount} 项`));
  meta.append(el("span", "cx-more-arrow", "▾"));
  summary.append(el("span", "", title), meta);
  details.addEventListener("toggle", () => onToggle?.(details.open));
  const body = el("div", "cx-more-body");
  body.append(...children);
  details.append(summary, body);
  return details;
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
  const prevScroll = container.scrollTop;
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

  const quickPills = [];
  if (state.answerMode !== "none") {
    quickPills.push(createCheckbox({
      labelText: "仅选项字母",
      title: "选择题答案仅显示 A/B/C/D，不附带选项正文",
      checked: Boolean(state.answerLettersOnly),
      disabled: state.running,
      onChange: (val) => handlers.onLettersOnlyChange?.(val)
    }));
  }
  if (state.answerMode !== "none" && stats.withStandardAnswer < stats.total) {
    quickPills.push(createCheckbox({
      labelText: `跳过无答案(${stats.total - stats.withStandardAnswer})`,
      title: "仅导出包含答案的题目，跳过未公布答案题",
      checked: Boolean(state.skipNoAnswer),
      disabled: state.running,
      onChange: (val) => handlers.onSkipNoAnswerChange?.(val)
    }));
  }
  if (stats.wrongCount > 0) {
    quickPills.push(createCheckbox({
      labelText: `仅错题(${stats.wrongCount})`,
      title: "仅导出本页答错题目生成错题本",
      checked: state.wrongOnly,
      disabled: state.running,
      onChange: handlers.onWrongOnlyChange
    }));
  }
  if (state.answerMode !== "none" && stats.withCorrectMyAnswerFallback > 0) {
    quickPills.push(createCheckbox({
      labelText: `答对兜底(${stats.withCorrectMyAnswerFallback})`,
      title: "无标准答案时采用已答对的我的答案",
      checked: state.useFallback,
      disabled: state.running,
      onChange: handlers.onFallbackChange
    }));
  }
  if (quickPills.length) {
    const grid = el("div", "cx-pills");
    grid.append(...quickPills);
    card.append(grid);
  }

  const advPills = [];
  if (stats.total > 1) {
    advPills.push(createCheckbox({
      labelText: "乱序模拟",
      title: "随机打乱题序（病例与配伍题保持成组）",
      checked: Boolean(state.shuffle),
      disabled: state.running,
      onChange: (val) => handlers.onShuffleChange?.(val)
    }));
  }
  advPills.push(
    createCheckbox({
      labelText: "紧凑排版",
      title: "双栏考卷 + 短选项横排，省纸省页",
      checked: Boolean(state.compactLayout),
      disabled: state.running,
      onChange: (val) => handlers.onCompactChange?.(val)
    }),
    createCheckbox({
      labelText: "挖空速背",
      title: "选择题转考点挖空句（适用于 DOCX/打印/Anki）",
      checked: Boolean(state.clozeMode),
      disabled: state.running,
      onChange: (val) => handlers.onClozeChange?.(val)
    }),
    createCheckbox({
      labelText: "高亮题眼",
      title: "标红加粗“不属于/错误/首选”等医学易错词",
      checked: Boolean(state.highlightKeywords),
      disabled: state.running,
      onChange: (val) => handlers.onHighlightChange?.(val)
    })
  );
  const advActive = countActiveSingleMore(state, stats.total);
  const advGrid = el("div", "cx-pills");
  advGrid.append(...advPills);
  card.append(
    createMoreDrawer({
      title: "更多排版与刷题选项",
      activeCount: advActive,
      open: Boolean(state.moreOpen),
      onToggle: (v) => handlers.onToggleMore?.(v),
      children: [advGrid]
    })
  );

  const filteredCount = countSingleFilteredQuestions(work, state);
  const actions = el("div", "cx-actions");
  const exportBtn = el(
    "button",
    "cx-btn",
    state.running ? "正在处理…" : filteredCount > 0 ? `导出 DOCX（${filteredCount} 题）` : "当前筛选无题目（0 题）"
  );
  exportBtn.type = "button";
  exportBtn.disabled = state.running || filteredCount === 0;
  exportBtn.addEventListener("click", handlers.onExport);
  actions.append(exportBtn);

  const quickRow = el("div", "cx-quick-row");
  for (const item of [
    { kind: "quiz", label: "离线刷题 HTML（双击即刷）", accent: true },
    { kind: "copy", label: "复制文本" },
    { kind: "markdown", label: "Markdown" },
    { kind: "anki", label: "Anki 卡片" },
    { kind: "print", label: "打印/PDF" }
  ]) {
    const btn = el("button", `cx-quick-btn${item.accent ? " cx-quick-accent" : ""}`, item.label);
    btn.type = "button";
    btn.disabled = state.running || filteredCount === 0;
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
  if (prevScroll > 0) container.scrollTop = prevScroll;
}
