import { prepareBatchWorks } from "../batch/batch-transform.js";
import { buildBatchFilterOptions, countActiveBatchMore, getListKindMeta } from "../shared/export-config.js";
import {
  createCheckbox,
  createMoreDrawer,
  createSegmented,
  createSheetHeader,
  el,
  renderSingleSheet
} from "./single-render.js";

export { renderSingleSheet };

function buildBatchOptionsCard(state, handlers) {
  const card = el("div", "cx-card");
  const quickGrid = el("div", "cx-pills");
  quickGrid.append(
    createCheckbox({ labelText: "自动去重", title: "自动去除重复题（识破乱序选项）", checked: state.deduplicate, disabled: state.running, onChange: handlers.onDedupChange }),
    createCheckbox({ labelText: "跳过无答案", title: "过滤已过期或未公布答案的题目", checked: Boolean(state.skipNoAnswer), disabled: state.running || state.answerMode === "none", onChange: (v) => handlers.onSkipNoAnswerChange?.(v) }),
    createCheckbox({ labelText: "仅选项字母", title: "选择题答案仅显示 A/B/C/D，不附带正文", checked: Boolean(state.answerLettersOnly), disabled: state.running || state.answerMode === "none", onChange: (v) => handlers.onLettersOnlyChange?.(v) }),
    createCheckbox({ labelText: "仅导出错题", title: "仅导出答错题目生成错题本", checked: state.wrongOnly, disabled: state.running, onChange: handlers.onWrongOnlyChange })
  );

  const advGrid = el("div", "cx-pills");
  advGrid.append(
    createCheckbox({ labelText: "紧凑排版", title: "双栏考卷 + 短选项横排，省纸省页", checked: Boolean(state.compactLayout), disabled: state.running, onChange: (v) => handlers.onCompactChange?.(v) }),
    createCheckbox({ labelText: "挖空速背", title: "选择题转考点挖空句", checked: Boolean(state.clozeMode), disabled: state.running, onChange: (v) => handlers.onClozeChange?.(v) }),
    createCheckbox({ labelText: "高亮题眼", title: "标红加粗“不属于/错误/首选”等医学易错词", checked: Boolean(state.highlightKeywords), disabled: state.running, onChange: (v) => handlers.onHighlightChange?.(v) }),
    createCheckbox({ labelText: "乱序模拟", title: "随机打乱题序（病例与配伍题成组保留）", checked: Boolean(state.shuffle), disabled: state.running, onChange: (v) => handlers.onShuffleChange?.(v) }),
    createCheckbox({ labelText: "答对兜底", title: "无标准答案时采用已答对的我的答案", checked: state.useFallback, disabled: state.running || state.answerMode === "none", onChange: handlers.onFallbackChange })
  );

  const advCount = countActiveBatchMore(state);

  card.append(
    el("span", "cx-label", "导出形式"),
    createSegmented({
      items: [
        { value: "merged", label: "合集DOCX" },
        { value: "zip", label: "独立ZIP" },
        { value: "print", label: "打印PDF" },
        { value: "quiz", label: "离线刷题" },
        { value: "markdown", label: "Markdown" },
        { value: "anki", label: "Anki" }
      ],
      currentValue: state.packMode,
      onChange: handlers.onPackChange,
      cols: 3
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
    quickGrid,
    createMoreDrawer({
      title: "更多排版与筛选",
      activeCount: advCount,
      open: Boolean(state.moreOpen),
      onToggle: (v) => handlers.onToggleMore?.(v),
      children: [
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
        el("span", "cx-label", "题型范围"),
        createSegmented({
          items: [
            { value: "all", label: "全部题型" },
            { value: "objective", label: "仅客观题" },
            { value: "subjective", label: "仅主观题" }
          ],
          currentValue: state.typeScope ?? "all",
          onChange: (v) => handlers.onScopeChange?.(v)
        }),
        advGrid
      ]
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
    const stText = info?.text ?? (item.exportable ? (item.isExpired ? "已过期（默认不选）" : item.status) : "未交");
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
  const cachedWorks = selected.map((item) => state.workCache.get(item.id)).filter(Boolean);
  const preview = allCached
    ? prepareBatchWorks(cachedWorks, buildBatchFilterOptions(state, { shuffle: false }))
    : null;
  const label = state.running
    ? "正在批量处理…"
    : allCached
      ? preview.totalQuestions > 0
        ? `立即导出（${preview.works.length} 份 · ${preview.totalQuestions} 题）`
        : "当前筛选无题目（0 题）"
      : `开始批量导出（${selected.length} 份）`;
  const startBtn = el("button", "cx-btn", label);
  startBtn.type = "button";
  startBtn.disabled = state.running || selected.length === 0 || (allCached && preview.totalQuestions === 0);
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
  const { noun } = getListKindMeta(state.listKind);
  ensureBatchShell(container, noun);
  const prevSheetScroll = container.scrollTop;
  const prevListScroll = container.querySelector(".cx-list")?.scrollTop ?? 0;
  const query = (state.searchQuery ?? "").trim().toLowerCase();
  const queryChanged = container._lastQuery !== undefined && container._lastQuery !== query;
  container._lastQuery = query;
  container._onSearch = handlers.onSearchChange;

  const searchInput = container.querySelector(".cx-search");
  if (searchInput && searchInput.value !== (state.searchQuery ?? "")) {
    searchInput.value = state.searchQuery ?? "";
  }
  if (searchInput) searchInput.disabled = state.running;

  container.querySelector(".cx-slot-head").replaceChildren(
    createSheetHeader(`${state.courseName} · 批量导出`, state.metaText, handlers.onClose)
  );
  container.querySelector(".cx-slot-card").replaceChildren(buildBatchOptionsCard(state, handlers));

  const toolbar = el("div", "cx-toolbar");
  const allBtn = el("button", "cx-chip", "全选已完成");
  allBtn.type = "button";
  allBtn.disabled = state.running;
  allBtn.addEventListener("click", handlers.onSelectAll);
  const invertBtn = el("button", "cx-chip", "反选");
  invertBtn.type = "button";
  invertBtn.disabled = state.running;
  invertBtn.addEventListener("click", () => handlers.onInvertSelection?.());
  const clearBtn = el("button", "cx-chip", "清空");
  clearBtn.type = "button";
  clearBtn.disabled = state.running;
  clearBtn.addEventListener("click", handlers.onClearAll);
  const cachedCount = orderedItems.reduce(
    (sum, i) => sum + (state.selectedIds.has(i.id) && state.workCache.has(i.id) ? state.workCache.get(i.id).stats.total : 0),
    0
  );
  const countText = cachedCount > 0 ? `已选 ${state.selectedIds.size} 份 · ${cachedCount}题` : `已选 ${state.selectedIds.size} 份${noun}`;
  const countSpan = el("span", "cx-sub", countText);
  countSpan.style.margin = "0 0 0 auto";
  toolbar.append(allBtn, invertBtn, clearBtn, countSpan);
  container.querySelector(".cx-slot-toolbar").replaceChildren(toolbar);

  const visibleItems = query
    ? orderedItems.filter((item) => item.title.toLowerCase().includes(query))
    : orderedItems;
  container.querySelector(".cx-slot-list").replaceChildren(buildBatchListRows(visibleItems, state, handlers));

  const selected = orderedItems.filter((item) => state.selectedIds.has(item.id));
  container.querySelector(".cx-slot-footer").replaceChildren(buildBatchFooter(selected, state, handlers));

  const nextList = container.querySelector(".cx-list");
  if (nextList && !queryChanged && prevListScroll > 0) nextList.scrollTop = prevListScroll;
  if (prevSheetScroll > 0) container.scrollTop = prevSheetScroll;
}
