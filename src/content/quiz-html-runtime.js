export const QUIZ_HTML_RUNTIME = `
(function () {
  var DATA = window.__CX_QUIZ_DATA__;
  if (!DATA || !Array.isArray(DATA.questions)) return;
  var QS = DATA.questions;
  var SKEY = DATA.storageKey || "cx_quiz_v1";
  var store = { records: {}, wrongIds: {}, order: QS.map(function (_, i) { return i; }), mode: "practice", theme: "" };

  function loadStore() {
    try {
      var raw = localStorage.getItem(SKEY);
      if (!raw) return;
      var p = JSON.parse(raw);
      if (p && typeof p === "object") {
        if (p.records) store.records = p.records;
        if (p.wrongIds) store.wrongIds = p.wrongIds;
        if (Array.isArray(p.order) && p.order.length === QS.length) store.order = p.order;
        if (p.mode === "study" || p.mode === "practice") store.mode = p.mode;
        if (p.theme === "dark" || p.theme === "light") store.theme = p.theme;
      }
    } catch (_) {}
  }
  function saveStore() {
    try { localStorage.setItem(SKEY, JSON.stringify(store)); } catch (_) {}
  }
  loadStore();
  if (store.theme) document.documentElement.setAttribute("data-theme", store.theme);

  var ui = { idx: 0, wrongOnly: false, chapter: "", type: "", query: "", sheetOpen: false, confirmReset: false, multiDraft: {} };
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function getFiltered() {
    var kw = ui.query.trim().toLowerCase();
    return store.order.map(function (i) { return QS[i]; }).filter(function (q) {
      if (ui.wrongOnly && !store.wrongIds[q.id]) return false;
      if (ui.chapter && q.chapter !== ui.chapter) return false;
      if (ui.type && q.type !== ui.type) return false;
      if (kw && q.plain.indexOf(kw) === -1) return false;
      return true;
    });
  }

  function recordResult(q, isOk, picked) {
    store.records[q.id] = { ok: isOk, picked: picked || [] };
    if (!isOk) store.wrongIds[q.id] = 1;
    else delete store.wrongIds[q.id];
    delete ui.multiDraft[q.id];
    saveStore();
    render();
  }

  function gradeChoice(q, pickedLetters) {
    var sortedPick = pickedLetters.slice().sort().join("");
    var sortedAns = (q.answerLetters || "").split("").sort().join("");
    if (!sortedAns) {
      recordResult(q, true, pickedLetters);
      return;
    }
    recordResult(q, sortedPick === sortedAns, pickedLetters);
  }

  function renderHeader(list) {
    var done = 0, okCount = 0;
    for (var k in store.records) {
      if (Object.prototype.hasOwnProperty.call(store.records, k)) {
        done += 1;
        if (store.records[k].ok) okCount += 1;
      }
    }
    var wrongCount = Object.keys(store.wrongIds).length;
    var rate = done ? Math.round((okCount / done) * 100) + "%" : "--";
    $("stat-line").textContent = "共 " + QS.length + " 题 · 已答 " + done + " · 正确率 " + rate + " · 错题 " + wrongCount;
    $("btn-mode").textContent = store.mode === "study" ? "📖 背题中" : "✏️ 刷题中";
    $("btn-mode").classList.toggle("active", store.mode === "study");
    $("btn-wrong").textContent = "错题(" + wrongCount + ")";
    $("btn-wrong").classList.toggle("active", ui.wrongOnly);
    $("pos-info").textContent = list.length ? (ui.idx + 1) + " / " + list.length : "0 / 0";
  }

  function renderOptions(q, rec) {
    var isStudy = store.mode === "study";
    var answered = Boolean(rec) || isStudy;
    var ansSet = {};
    (q.answerLetters || "").split("").forEach(function (ch) { if (ch) ansSet[ch] = 1; });
    var pickSet = {};
    var activePicks = rec ? (rec.picked || []) : (ui.multiDraft[q.id] || []);
    activePicks.forEach(function (ch) { pickSet[ch] = 1; });

    var opts = q.options || [];
    if (!opts.length && q.kind === "judge") {
      opts = [{ key: "对", html: "正确（对）" }, { key: "错", html: "错误（错）" }];
    }
    if (!opts.length) return "";

    var html = '<div class="opts">';
    opts.forEach(function (opt) {
      var cls = "opt-btn";
      if (answered && q.answerLetters) {
        if (ansSet[opt.key]) cls += " correct";
        else if (pickSet[opt.key]) cls += " wrong";
      } else if (pickSet[opt.key]) {
        cls += " picked";
      }
      html += '<button type="button" class="' + cls + '" data-key="' + esc(opt.key) + '"' + (answered ? " disabled" : "") + '>'
        + '<span class="opt-key">' + esc(opt.key) + '</span>'
        + '<span class="opt-body">' + opt.html + '</span></button>';
    });
    html += "</div>";
    if (q.kind === "multi" && !answered) {
      var canSubmit = activePicks.length > 0;
      html += '<div class="action-row"><button type="button" id="btn-submit-multi" class="primary-btn"' + (canSubmit ? "" : " disabled") + '>确认提交（已选 ' + esc(activePicks.slice().sort().join("")) + '）</button></div>';
    }
    return html;
  }

  function renderAnswerPanel(q, rec) {
    var isStudy = store.mode === "study";
    var isText = q.kind === "text";
    if (!isStudy && !rec) {
      if (!isText) return "";
      return '<div class="action-row"><button type="button" id="btn-reveal" class="primary-btn">查看参考答案</button></div>';
    }
    if (isText && rec && rec.revealed && rec.ok === null) {
      return '<div class="answer-box"><div class="answer-head">参考答案</div><div>' + (q.answerHtml || "（暂无标准答案）") + '</div></div>'
        + '<div class="action-row">'
        + '<button type="button" id="btn-mark-ok" class="pill-btn active">✓ 已掌握</button>'
        + '<button type="button" id="btn-mark-bad" class="pill-btn">✗ 标为错题</button></div>';
    }
    var bad = Boolean(rec && rec.ok === false);
    var head = isStudy ? "参考答案" : bad ? "✗ 回答错误 · 正确答案" : "✓ 回答正确";
    var redoBtn = !isStudy && rec ? '<button type="button" id="btn-redo-one" class="mini-link">重做本题</button>' : "";
    return '<div class="answer-box' + (bad ? " bad" : "") + '"><div class="answer-head-row"><span class="answer-head">' + head + '</span>' + redoBtn + '</div><div>' + (q.answerHtml || "（暂无标准答案）") + '</div></div>';
  }

  function renderSummaryCard(list) {
    if (store.mode === "study" || !list.length) return "";
    var done = 0, ok = 0, wrongIds = [];
    list.forEach(function (q) {
      var r = store.records[q.id];
      if (r && r.ok !== null) {
        done += 1;
        if (r.ok) ok += 1;
        else wrongIds.push(q.id);
      }
    });
    if (done < list.length) return "";
    var rate = Math.round((ok / list.length) * 100);
    var wrongBtn = wrongIds.length
      ? '<button type="button" id="btn-retry-wrong" class="primary-btn">📌 只刷本次错题（' + wrongIds.length + ' 题）</button>'
      : "";
    return '<div class="summary-card"><div>🎉 本轮全部答完</div><div class="summary-score">' + rate + '%</div>'
      + '<div class="stat-line">答对 ' + ok + ' / ' + list.length + ' 题 · 错题 ' + wrongIds.length + ' 题</div>'
      + '<div class="action-row">' + wrongBtn
      + '<button type="button" id="btn-restart-all" class="pill-btn">🔁 清零重刷</button></div></div>';
  }

  function resetAllProgress() {
    store.records = {}; store.wrongIds = {}; ui.multiDraft = {};
    ui.idx = 0; ui.wrongOnly = false; ui.sheetOpen = false; ui.confirmReset = false;
    saveStore(); render();
  }

  function bindCardEvents(q, rec) {
    var opts = document.querySelectorAll(".opt-btn[data-key]");
    opts.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var key = btn.getAttribute("data-key");
        if (q.kind === "multi") {
          var cur = (ui.multiDraft[q.id] || []).slice();
          var pos = cur.indexOf(key);
          if (pos >= 0) cur.splice(pos, 1); else cur.push(key);
          ui.multiDraft[q.id] = cur;
          render();
        } else {
          gradeChoice(q, [key]);
        }
      });
    });
    var submitBtn = $("btn-submit-multi");
    if (submitBtn) submitBtn.addEventListener("click", function () { gradeChoice(q, ui.multiDraft[q.id] || []); });
    var revealBtn = $("btn-reveal");
    if (revealBtn) revealBtn.addEventListener("click", function () { store.records[q.id] = { ok: null, revealed: true }; render(); });
    var okBtn = $("btn-mark-ok");
    if (okBtn) okBtn.addEventListener("click", function () { recordResult(q, true, []); });
    var badBtn = $("btn-mark-bad");
    if (badBtn) badBtn.addEventListener("click", function () { recordResult(q, false, []); });
    var redoBtn = $("btn-redo-one");
    if (redoBtn) redoBtn.addEventListener("click", function () { delete store.records[q.id]; delete ui.multiDraft[q.id]; saveStore(); render(); });
    var retryWrongBtn = $("btn-retry-wrong");
    if (retryWrongBtn) retryWrongBtn.addEventListener("click", function () {
      Object.keys(store.wrongIds).forEach(function (id) { delete store.records[id]; });
      ui.wrongOnly = true; ui.idx = 0; saveStore(); render();
    });
    var restartBtn = $("btn-restart-all");
    if (restartBtn) restartBtn.addEventListener("click", function () { resetAllProgress(); });
  }

  function renderSheet(list) {
    var box = $("sheet-host");
    if (!ui.sheetOpen) { ui.confirmReset = false; box.innerHTML = ""; return; }
    var grid = list.map(function (q, i) {
      var rec = store.records[q.id];
      var cls = "cell-btn" + (i === ui.idx ? " cur" : "") + (rec && rec.ok === true ? " ok" : rec && rec.ok === false ? " bad" : "");
      return '<button type="button" class="' + cls + '" data-jump="' + i + '">' + (i + 1) + "</button>";
    }).join("");
    var resetCls = ui.confirmReset ? "pill-btn danger" : "pill-btn";
    var resetLabel = ui.confirmReset ? "⚠️ 再次点击确认清零" : "🗑️ 清空进度";
    box.innerHTML = '<div class="sheet-backdrop" id="sheet-bg"><div class="sheet">'
      + '<div class="head-row"><strong>答题卡（' + list.length + ' 题）</strong><button type="button" id="sheet-close" class="pill-btn">关闭</button></div>'
      + '<div class="sheet-grid">' + grid + '</div>'
      + '<div class="action-row"><button type="button" id="btn-shuffle" class="pill-btn">🔀 随机打乱</button>'
      + '<button type="button" id="btn-reset" class="' + resetCls + '">' + resetLabel + "</button></div></div></div>";
    $("sheet-bg").addEventListener("click", function (e) { if (e.target.id === "sheet-bg") { ui.sheetOpen = false; render(); } });
    $("sheet-close").addEventListener("click", function () { ui.sheetOpen = false; render(); });
    document.querySelectorAll("[data-jump]").forEach(function (b) {
      b.addEventListener("click", function () { ui.idx = Number(b.getAttribute("data-jump")); ui.sheetOpen = false; render(); });
    });
    $("btn-shuffle").addEventListener("click", function () {
      for (var i = store.order.length - 1; i > 0; i -= 1) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = store.order[i]; store.order[i] = store.order[j]; store.order[j] = t;
      }
      ui.idx = 0; ui.sheetOpen = false; saveStore(); render();
    });
    $("btn-reset").addEventListener("click", function () {
      if (!ui.confirmReset) { ui.confirmReset = true; render(); return; }
      resetAllProgress();
    });
  }

  function render() {
    var list = getFiltered();
    if (ui.idx >= list.length) ui.idx = Math.max(0, list.length - 1);
    renderHeader(list);
    $("btn-prev").disabled = ui.idx <= 0;
    $("btn-next").disabled = ui.idx >= list.length - 1;
    var host = $("card-host");
    if (!list.length) {
      host.innerHTML = '<div class="card empty">' + (ui.wrongOnly ? "当前没有错题，太棒了！" : "没有符合筛选条件的题目。") + "</div>";
      renderSheet(list);
      return;
    }
    var q = list[ui.idx];
    var rec = store.records[q.id];
    var chapBadge = q.chapter ? '<span>' + esc(q.chapter) + "</span>" : "";
    var wrongTag = q.wasWrong ? '<span class="badge badge-warn">原错题</span>' : "";
    var sharedHtml = q.sharedHtml ? '<div class="shared-box">' + q.sharedHtml + "</div>" : "";
    host.innerHTML = '<div class="card">'
      + '<div class="meta-row"><div><span class="badge">' + esc(q.type) + "</span> " + wrongTag + '</div>' + chapBadge + "</div>"
      + sharedHtml + '<div class="q-stem"><b>' + (ui.idx + 1) + ". </b>" + q.stemHtml + "</div>"
      + renderOptions(q, rec) + renderAnswerPanel(q, rec) + "</div>" + renderSummaryCard(list);
    bindCardEvents(q, rec);
    renderSheet(list);
  }

  $("btn-mode").addEventListener("click", function () { store.mode = store.mode === "study" ? "practice" : "study"; saveStore(); render(); });
  $("btn-wrong").addEventListener("click", function () { ui.wrongOnly = !ui.wrongOnly; ui.idx = 0; render(); });
  $("btn-sheet").addEventListener("click", function () { ui.sheetOpen = true; render(); });
  $("btn-theme").addEventListener("click", function () {
    var dark = document.documentElement.getAttribute("data-theme") === "dark" ||
      (!document.documentElement.getAttribute("data-theme") && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    store.theme = dark ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", store.theme);
    saveStore();
  });
  $("btn-prev").addEventListener("click", function () { if (ui.idx > 0) { ui.idx -= 1; render(); } });
  $("btn-next").addEventListener("click", function () { var list = getFiltered(); if (ui.idx < list.length - 1) { ui.idx += 1; render(); } });
  $("search-box").addEventListener("input", function (e) { ui.query = e.target.value || ""; ui.idx = 0; render(); });
  if ($("sel-chapter")) $("sel-chapter").addEventListener("change", function (e) { ui.chapter = e.target.value; ui.idx = 0; render(); });
  if ($("sel-type")) $("sel-type").addEventListener("change", function (e) { ui.type = e.target.value; ui.idx = 0; render(); });

  document.addEventListener("keydown", function (e) {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "SELECT" || e.target.tagName === "TEXTAREA")) return;
    if (e.key === "ArrowLeft") $("btn-prev").click();
    else if (e.key === "ArrowRight") $("btn-next").click();
    else if (e.key === "Escape" && ui.sheetOpen) { ui.sheetOpen = false; render(); }
    else if (e.key === "Enter") {
      var sub = $("btn-submit-multi");
      if (sub && !sub.disabled) sub.click();
      else $("btn-next").click();
    } else if (e.key === " ") {
      var rev = $("btn-reveal");
      if (rev) { e.preventDefault(); rev.click(); }
    } else {
      var keyMap = { "1": 0, "2": 1, "3": 2, "4": 3, "5": 4, "6": 5, a: 0, b: 1, c: 2, d: 3, e: 4, f: 5 };
      var k = keyMap[String(e.key || "").toLowerCase()];
      if (k !== undefined) {
        var btns = document.querySelectorAll(".opt-btn:not(:disabled)");
        if (btns[k]) btns[k].click();
      }
    }
  });
  render();
})();
`;
