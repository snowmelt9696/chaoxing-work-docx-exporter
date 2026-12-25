function el(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function createSegmented({ items, currentValue, onChange, cols = 3 }) {
  const colClass = cols === 2 ? " cx-seg-2" : cols === 4 ? " cx-seg-4" : "";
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

function createCheckbox({ labelText, checked, disabled, onChange }) {
  const label = el("label", "cx-check");
  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = checked;
  input.disabled = disabled;
  input.addEventListener("change", () => onChange(input.checked));
  label.append(input, el("span", "", labelText));
  return label;
}

function createSheetHeader(titleText, subText, onClose) {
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
    { kind: "anki", label: "Anki 卡片" }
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

function buildBatchOptionsCard(state, handlers) {
  const card = el("div", "cx-card");
  card.append(
    el("span", "cx-label", "导出形式"),
    createSegmented({
      items: [
        { value: "merged", label: "合集 DOCX" },
        { value: "zip", label: "独立 ZIP" },
        { value: "markdown", label: "Markdown" },
        { value: "anki", label: "Anki 卡片" }
      ],
      currentValue: state.packMode,
      onChange: handlers.onPackChange,
      cols: 4
    }),
    el("span", "cx-label", "答案排版"),
    createSegmented({
      items: [
        { value: "inline", label: "紧跟题后" },
        { value: "end", label: "附在文末" },
        { value: "none", label: "不含答案" }
      ],
      currentValue: state.answerMode,
      onChange: handlers.onModeChange
    }),
    el("span", "cx-label", "章节顺序"),
    createSegmented({
      items: [
        { value: false, label: "原序（新→旧）" },
        { value: true, label: "反转（旧→新）" }
      ],
      currentValue: state.reverseOrder,
      onChange: handlers.onOrderChange,
      cols: 2
    }),
    createCheckbox({ labelText: "自动去除重复题", checked: state.deduplicate, disabled: state.running, onChange: handlers.onDedupChange }),
    createCheckbox({ labelText: "仅导出错题（生成错题本）", checked: state.wrongOnly, disabled: state.running, onChange: handlers.onWrongOnlyChange }),
    createCheckbox({
      labelText: "无标准答案时采用已答对的我的答案",
      checked: state.useFallback,
      disabled: state.running || state.answerMode === "none",
      onChange: handlers.onFallbackChange
    })
  );
  return card;
}

function buildBatchListRows(visibleItems, state, handlers) {
  const listBox = el("div", "cx-list");
  if (!visibleItems.length) {
    listBox.append(el("div", "cx-empty", state.searchQuery ? "没有匹配关键词的作业" : "暂无可展示项目"));
    return listBox;
  }
  visibleItems.forEach((item, idx) => {
    const row = el("label", `cx-row${item.exportable ? "" : " disabled"}`);
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = state.selectedIds.has(item.id);
    cb.disabled = state.running || !item.exportable;
    cb.addEventListener("change", () => handlers.onToggleItem(item.id, cb.checked));

    const info = state.rowStatus.get(item.id);
    const stText = info?.text ?? (item.exportable ? item.status : "未交");
    row.append(
      cb,
      el("span", "cx-row-title", `${String(idx + 1).padStart(2, "0")}. ${item.title}`),
      el("span", `cx-row-status${info?.tone ? ` ${info.tone}` : ""}`, stText)
    );
    listBox.append(row);
  });
  return listBox;
}

function buildBatchFooter(selected, state, handlers) {
  const frag = document.createDocumentFragment();
  const statusEl = el("div", `cx-status${state.statusIsError ? " err" : ""}`, state.statusText);
  if (state.progress > 0 && state.progress < 100) {
    const bar = el("div", "cx-bar");
    const fill = el("div", "cx-bar-fill");
    fill.style.width = `${state.progress}%`;
    bar.append(fill);
    statusEl.append(bar);
  }

  const actions = el("div", "cx-actions");
  if (state.running) {
    const stopBtn = el("button", "cx-btn cx-btn-sec", "停止");
    stopBtn.type = "button";
    stopBtn.addEventListener("click", handlers.onCancel);
    actions.append(stopBtn);
  } else if (state.failedIds.size > 0) {
    const retryBtn = el("button", "cx-btn cx-btn-sec", `重试失败(${state.failedIds.size})`);
    retryBtn.type = "button";
    retryBtn.addEventListener("click", handlers.onRetryFailed);
    actions.append(retryBtn);
  }

  const allCached = selected.length > 0 && selected.every((item) => state.workCache.has(item.id));
  const label = state.running
    ? "正在批量处理…"
    : allCached
      ? `立即导出（${selected.length} 份，已缓存）`
      : `开始批量导出（${selected.length} 份）`;
  const startBtn = el("button", "cx-btn", label);
  startBtn.type = "button";
  startBtn.disabled = state.running || selected.length === 0;
  startBtn.addEventListener("click", handlers.onStart);
  actions.append(startBtn);

  frag.append(statusEl, actions, el("div", "cx-credit", "by snowmelt"));
  return frag;
}

function ensureBatchShell(container, noun) {
  if (container.dataset.view === "batch") return;
  container.dataset.view = "batch";
  container.innerHTML = "";
  const search = el("input", "cx-search");
  search.type = "search";
  search.placeholder = `搜索${noun}名称…`;
  search.addEventListener("input", () => container._onSearch?.(search.value));

  container.append(
    el("div", "cx-slot-head"),
    el("div", "cx-slot-card"),
    el("div", "cx-slot-toolbar"),
    search,
    el("div", "cx-slot-list"),
    el("div", "cx-slot-footer")
  );
}

export function renderBatchSheet({ container, state, orderedItems, handlers }) {
  const noun = state.listKind === "exam" ? "考试" : "作业";
  ensureBatchShell(container, noun);
  container._onSearch = handlers.onSearchChange;

  const searchInput = container.querySelector(".cx-search");
  if (searchInput && searchInput.value !== (state.searchQuery ?? "")) {
    searchInput.value = state.searchQuery ?? "";
  }
  if (searchInput) searchInput.disabled = state.running;

  const headSlot = container.querySelector(".cx-slot-head");
  headSlot.replaceChildren(
    createSheetHeader(`${state.courseName} · 批量导出`, state.metaText, handlers.onClose)
  );
  container.querySelector(".cx-slot-card").replaceChildren(buildBatchOptionsCard(state, handlers));

  const toolbar = el("div", "cx-toolbar");
  const allBtn = el("button", "cx-chip", "全选已完成");
  allBtn.type = "button";
  allBtn.disabled = state.running;
  allBtn.addEventListener("click", handlers.onSelectAll);
  const clearBtn = el("button", "cx-chip", "清空");
  clearBtn.type = "button";
  clearBtn.disabled = state.running;
  clearBtn.addEventListener("click", handlers.onClearAll);
  const invertBtn = el("button", "cx-chip", "反选");
  invertBtn.type = "button";
  invertBtn.disabled = state.running;
  invertBtn.addEventListener("click", () => handlers.onInvertSelection?.());
  const cachedCount = orderedItems.reduce((sum, i) => sum + (state.selectedIds.has(i.id) && state.workCache.has(i.id) ? state.workCache.get(i.id).stats.total : 0), 0);
  const countText = cachedCount > 0 ? `已选 ${state.selectedIds.size} 份 · ${cachedCount}题` : `已选 ${state.selectedIds.size} 份${noun}`;
  const countSpan = el("span", "cx-sub", countText);
  countSpan.style.margin = "0 0 0 auto";
  toolbar.append(allBtn, invertBtn, clearBtn, countSpan);
  container.querySelector(".cx-slot-toolbar").replaceChildren(toolbar);

  const query = (state.searchQuery ?? "").trim().toLowerCase();
  const visibleItems = query
    ? orderedItems.filter((item) => item.title.toLowerCase().includes(query))
    : orderedItems;
  container.querySelector(".cx-slot-list").replaceChildren(buildBatchListRows(visibleItems, state, handlers));

  const selected = orderedItems.filter((item) => state.selectedIds.has(item.id));
  container.querySelector(".cx-slot-footer").replaceChildren(buildBatchFooter(selected, state, handlers));
}
