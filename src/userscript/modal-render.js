function createSegmented(items, currentValue, onChange, twoCol = false) {
  const wrap = document.createElement("div");
  wrap.className = `cx-seg${twoCol ? " cx-seg-2" : ""}`;
  for (const item of items) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = item.label;
    btn.setAttribute("aria-checked", String(item.value === currentValue));
    btn.addEventListener("click", () => onChange(item.value));
    wrap.append(btn);
  }
  return wrap;
}

function createCheckbox(labelText, checked, disabled, onChange) {
  const label = document.createElement("label");
  label.className = "cx-check";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = checked;
  input.disabled = disabled;
  input.addEventListener("change", () => onChange(input.checked));
  const span = document.createElement("span");
  span.textContent = labelText;
  label.append(input, span);
  return label;
}

export function renderSingleSheet({ container, work, state, handlers }) {
  container.innerHTML = "";
  const { stats } = work;
  const typeText = stats.distinctTypes
    .map((t) => `${t.replace(/题$/, "")} ${stats.typeCounts[t]}`)
    .join(" / ");

  const head = document.createElement("div");
  head.className = "cx-head";
  head.innerHTML = `<div><h2 class="cx-title">${work.documentTitle}</h2><p class="cx-sub">共 ${stats.total} 题（${typeText}）· 标准答案 ${stats.withStandardAnswer}/${stats.total}</p></div>`;
  const closeBtn = document.createElement("button");
  closeBtn.className = "cx-close";
  closeBtn.type = "button";
  closeBtn.textContent = "×";
  closeBtn.addEventListener("click", handlers.onClose);
  head.append(closeBtn);

  const card = document.createElement("div");
  card.className = "cx-card";
  const modeLabel = document.createElement("span");
  modeLabel.className = "cx-label";
  modeLabel.textContent = "答案排版";
  card.append(
    modeLabel,
    createSegmented(
      [
        { value: "inline", label: "紧跟题后" },
        { value: "end", label: "附在文末" },
        { value: "none", label: "不含答案" }
      ],
      state.answerMode,
      handlers.onModeChange
    )
  );

  if (state.answerMode !== "none" && stats.withCorrectMyAnswerFallback > 0) {
    card.append(
      createCheckbox(
        `采用已答对的我的答案（${stats.withCorrectMyAnswerFallback} 题）`,
        state.useFallback,
        state.running,
        handlers.onFallbackChange
      )
    );
  }
  if (stats.wrongCount > 0) {
    card.append(
      createCheckbox(
        `仅导出错题（${stats.wrongCount} 题）`,
        state.wrongOnly,
        state.running,
        handlers.onWrongOnlyChange
      )
    );
  }

  const statusEl = document.createElement("p");
  statusEl.className = `cx-status${state.statusIsError ? " err" : ""}`;
  statusEl.textContent = state.statusText;

  const actions = document.createElement("div");
  actions.className = "cx-actions";
  const exportBtn = document.createElement("button");
  exportBtn.className = "cx-btn";
  exportBtn.type = "button";
  exportBtn.disabled = state.running;
  exportBtn.textContent = state.running ? "正在处理…" : "导出 DOCX";
  exportBtn.addEventListener("click", handlers.onExport);
  actions.append(exportBtn);

  const credit = document.createElement("div");
  credit.className = "cx-credit";
  credit.textContent = "by snowmelt";

  container.append(head, card, statusEl, actions, credit);
}

export function renderBatchSheet({ container, state, orderedItems, handlers }) {
  container.innerHTML = "";
  const noun = state.listKind === "exam" ? "考试" : "作业";

  const head = document.createElement("div");
  head.className = "cx-head";
  head.innerHTML = `<div><h2 class="cx-title">${state.courseName} · 批量导出</h2><p class="cx-sub">${state.metaText}</p></div>`;
  const closeBtn = document.createElement("button");
  closeBtn.className = "cx-close";
  closeBtn.type = "button";
  closeBtn.textContent = "×";
  closeBtn.addEventListener("click", handlers.onClose);
  head.append(closeBtn);

  const card = document.createElement("div");
  card.className = "cx-card";
  card.append(
    Object.assign(document.createElement("span"), { className: "cx-label", textContent: "导出形式" }),
    createSegmented(
      [
        { value: "merged", label: "合并 1 份 DOCX" },
        { value: "zip", label: "独立 DOCX (ZIP)" }
      ],
      state.packMode,
      handlers.onPackChange,
      true
    ),
    Object.assign(document.createElement("span"), { className: "cx-label", textContent: "答案排版" }),
    createSegmented(
      [
        { value: "inline", label: "紧跟题后" },
        { value: "end", label: "附在文末" },
        { value: "none", label: "不含答案" }
      ],
      state.answerMode,
      handlers.onModeChange
    ),
    Object.assign(document.createElement("span"), { className: "cx-label", textContent: "章节顺序" }),
    createSegmented(
      [
        { value: false, label: "原序（新→旧）" },
        { value: true, label: "反转（旧→新）" }
      ],
      state.reverseOrder,
      handlers.onOrderChange,
      true
    ),
    createCheckbox("自动去除重复题", state.deduplicate, state.running, handlers.onDedupChange),
    createCheckbox("仅导出错题（生成错题本）", state.wrongOnly, state.running, handlers.onWrongOnlyChange),
    createCheckbox(
      "无标准答案时采用已答对的我的答案",
      state.useFallback,
      state.running || state.answerMode === "none",
      handlers.onFallbackChange
    )
  );

  const toolbar = document.createElement("div");
  toolbar.className = "cx-toolbar";
  const allBtn = document.createElement("button");
  allBtn.className = "cx-chip";
  allBtn.type = "button";
  allBtn.textContent = "全选已完成";
  allBtn.disabled = state.running;
  allBtn.addEventListener("click", handlers.onSelectAll);
  const clearBtn = document.createElement("button");
  clearBtn.className = "cx-chip";
  clearBtn.type = "button";
  clearBtn.textContent = "清空";
  clearBtn.disabled = state.running;
  clearBtn.addEventListener("click", handlers.onClearAll);
  const countSpan = document.createElement("span");
  countSpan.className = "cx-sub";
  countSpan.style.margin = "0 0 0 auto";
  countSpan.textContent = `已选 ${state.selectedIds.size} 份${noun}`;
  toolbar.append(allBtn, clearBtn, countSpan);

  const listBox = document.createElement("div");
  listBox.className = "cx-list";
  orderedItems.forEach((item, idx) => {
    const row = document.createElement("label");
    row.className = `cx-row${item.exportable ? "" : " disabled"}`;
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = state.selectedIds.has(item.id);
    cb.disabled = state.running || !item.exportable;
    cb.addEventListener("change", () => handlers.onToggleItem(item.id, cb.checked));

    const title = document.createElement("span");
    title.className = "cx-row-title";
    title.textContent = `${String(idx + 1).padStart(2, "0")}. ${item.title}`;

    const info = state.rowStatus.get(item.id);
    const st = document.createElement("span");
    st.className = `cx-row-status${info?.tone ? ` ${info.tone}` : ""}`;
    st.textContent = info?.text ?? (item.exportable ? item.status : "未交");
    row.append(cb, title, st);
    listBox.append(row);
  });

  const statusEl = document.createElement("div");
  statusEl.className = `cx-status${state.statusIsError ? " err" : ""}`;
  statusEl.textContent = state.statusText;
  if (state.progress > 0 && state.progress < 100) {
    const bar = document.createElement("div");
    bar.className = "cx-bar";
    const fill = document.createElement("div");
    fill.className = "cx-bar-fill";
    fill.style.width = `${state.progress}%`;
    bar.append(fill);
    statusEl.append(bar);
  }

  const actions = document.createElement("div");
  actions.className = "cx-actions";
  if (state.running) {
    const stopBtn = document.createElement("button");
    stopBtn.className = "cx-btn cx-btn-sec";
    stopBtn.type = "button";
    stopBtn.textContent = "停止";
    stopBtn.addEventListener("click", handlers.onCancel);
    actions.append(stopBtn);
  } else if (state.failedIds.size > 0) {
    const retryBtn = document.createElement("button");
    retryBtn.className = "cx-btn cx-btn-sec";
    retryBtn.type = "button";
    retryBtn.textContent = `重试失败(${state.failedIds.size})`;
    retryBtn.addEventListener("click", handlers.onRetryFailed);
    actions.append(retryBtn);
  }

  const selected = orderedItems.filter((item) => state.selectedIds.has(item.id));
  const allCached = selected.length > 0 && selected.every((item) => state.workCache.has(item.id));
  const startBtn = document.createElement("button");
  startBtn.className = "cx-btn";
  startBtn.type = "button";
  startBtn.disabled = state.running || selected.length === 0;
  startBtn.textContent = state.running
    ? "正在批量处理…"
    : allCached
      ? `立即导出（${selected.length} 份，已缓存）`
      : `开始批量导出（${selected.length} 份）`;
  startBtn.addEventListener("click", handlers.onStart);
  actions.append(startBtn);

  const credit = document.createElement("div");
  credit.className = "cx-credit";
  credit.textContent = "by snowmelt";

  container.append(head, card, toolbar, listBox, statusEl, actions, credit);
}
