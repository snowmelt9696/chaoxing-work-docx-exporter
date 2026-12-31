export const QUIZ_HTML_RUNTIME = `
(function () {
  var ST = window.__CX_QUIZ_STATE__;
  if (!ST) return;
  var store = ST.store;
  var autoTimer = null;
  var ui = { idx: 0, wrongOnly: false, starOnly: false, chapter: "", type: "", query: "", sheetOpen: false, confirmReset: false, multiDraft: {} };
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function clearAutoTimer() { if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; } }

  if (store.lastId) {
    var initList = ST.filterQuestions(ui);
    for (var k = 0; k < initList.length; k += 1) {
      if (initList[k].id === store.lastId) { ui.idx = k; break; }
    }
  }

  function recordResult(q, isOk, picked) {
    clearAutoTimer();
    store.records[q.id] = { ok: isOk, picked: picked || [] };
    if (!isOk) store.wrongIds[q.id] = 1;
    else delete store.wrongIds[q.id];
    delete ui.multiDraft[q.id];
    ST.saveStore();
    render();
    if (isOk && store.autoNext && store.mode === "practice") {
      autoTimer = setTimeout(function () {
        autoTimer = null;
        var list = ST.filterQuestions(ui);
        if (ui.idx < list.length - 1) { ui.idx += 1; render(); }
      }, 650);
    }
  }

  function gradeChoice(q, pickedLetters) {
    var sortedPick = pickedLetters.slice().sort().join("");
    var sortedAns = (q.answerLetters || "").split("").sort().join("");
    recordResult(q, !sortedAns || sortedPick === sortedAns, pickedLetters);
  }

  function resetAllProgress(keepStars) {
    clearAutoTimer();
    store.records = {}; store.wrongIds = {};
    if (!keepStars) store.starIds = {};
    store.lastId = "";
    ui.multiDraft = {}; ui.idx = 0; ui.wrongOnly = false; ui.starOnly = false;
    ui.sheetOpen = false; ui.confirmReset = false;
    ST.saveStore(); render();
  }

  function renderHeader(list) {
    var st = ST.computeStats();
    $("stat-line").textContent = "共 " + st.total + " 题 · 已答 " + st.done + " · 正确率 " + st.rate + " · 错题 " + st.wrongCount;
    var prog = $("top-prog-fill");
    if (prog) prog.style.width = st.pct + "%";
    $("btn-mode").textContent = store.mode === "study" ? "📖 背题中" : "✏️ 刷题中";
    $("btn-mode").classList.toggle("active", store.mode === "study");
    $("btn-wrong").textContent = "错题(" + st.wrongCount + ")";
    $("btn-wrong").classList.toggle("active", ui.wrongOnly);
    $("btn-star-filter").textContent = "⭐ 收藏(" + st.starCount + ")";
    $("btn-star-filter").classList.toggle("active", ui.starOnly);
    $("pos-info").textContent = list.length ? (ui.idx + 1) + " / " + list.length : "0 / 0";
  }

  function renderOptions(q, rec) {
    var answered = Boolean(rec) || store.mode === "study";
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
      } else if (pickSet[opt.key]) cls += " picked";
      html += '<button type="button" class="' + cls + '" data-key="' + esc(opt.key) + '"' + (answered ? " disabled" : "") + '>'
        + '<span class="opt-key">' + esc(opt.key) + '</span><span class="opt-body">' + opt.html + "</span></button>";
    });
    html += "</div>";
    if (q.kind === "multi" && !answered) {
      html += '<div class="action-row"><button type="button" id="btn-submit-multi" class="primary-btn"' + (activePicks.length ? "" : " disabled") + '>确认提交（已选 ' + esc(activePicks.slice().sort().join("")) + "）</button></div>";
    }
    return html;
  }

  function renderAnswerPanel(q, rec) {
    var isStudy = store.mode === "study";
    if (!isStudy && !rec) {
      return q.kind === "text" ? '<div class="action-row"><button type="button" id="btn-reveal" class="primary-btn">查看参考答案</button></div>' : "";
    }
    if (q.kind === "text" && rec && rec.revealed && rec.ok === null) {
      return '<div class="answer-box"><div class="answer-head">参考答案</div><div>' + (q.answerHtml || "（暂无标准答案）") + '</div></div>'
        + '<div class="action-row"><button type="button" id="btn-mark-ok" class="pill-btn active">✓ 已掌握</button>'
        + '<button type="button" id="btn-mark-bad" class="pill-btn">✗ 标为错题</button></div>';
    }
    var bad = Boolean(rec && rec.ok === false);
    var head = isStudy ? "参考答案" : bad ? "✗ 回答错误 · 正确答案" : "✓ 回答正确";
    var redoBtn = !isStudy && rec ? '<button type="button" id="btn-redo-one" class="mini-link">重做本题</button>' : "";
    return '<div class="answer-box' + (bad ? " bad" : "") + '"><div class="answer-head-row"><span class="answer-head">' + head + "</span>" + redoBtn + "</div><div>" + (q.answerHtml || "（暂无标准答案）") + "</div></div>";
  }

  function renderSummaryCard(list) {
    if (store.mode === "study" || !list.length) return "";
    var done = 0, ok = 0, wrongIds = [];
    list.forEach(function (q) {
      var r = store.records[q.id];
      if (r && r.ok !== null) { done += 1; if (r.ok) ok += 1; else wrongIds.push(q.id); }
    });
    if (done < list.length) return "";
    var rate = Math.round((ok / list.length) * 100);
    var wrongBtn = wrongIds.length ? '<button type="button" id="btn-retry-wrong" class="primary-btn">📌 只刷本次错题（' + wrongIds.length + " 题）</button>" : "";
    return '<div class="summary-card"><div>🎉 本轮全部答完</div><div class="summary-score">' + rate + '%</div>'
      + '<div class="stat-line">答对 ' + ok + " / " + list.length + " 题 · 错题 " + wrongIds.length + ' 题</div>'
      + '<div class="action-row">' + wrongBtn + '<button type="button" id="btn-restart-all" class="pill-btn">🔁 清零重刷</button></div></div>';
  }

  function bindCardEvents(q) {
    document.querySelectorAll(".opt-btn[data-key]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var key = btn.getAttribute("data-key");
        if (q.kind === "multi") {
          var cur = (ui.multiDraft[q.id] || []).slice();
          var pos = cur.indexOf(key);
          if (pos >= 0) cur.splice(pos, 1); else cur.push(key);
          ui.multiDraft[q.id] = cur;
          render();
        } else gradeChoice(q, [key]);
      });
    });
    if ($("btn-star-one")) $("btn-star-one").addEventListener("click", function () {
      if (store.starIds[q.id]) delete store.starIds[q.id]; else store.starIds[q.id] = 1;
      ST.saveStore(); render();
    });
    if ($("btn-submit-multi")) $("btn-submit-multi").addEventListener("click", function () { gradeChoice(q, ui.multiDraft[q.id] || []); });
    if ($("btn-reveal")) $("btn-reveal").addEventListener("click", function () { store.records[q.id] = { ok: null, revealed: true }; render(); });
    if ($("btn-mark-ok")) $("btn-mark-ok").addEventListener("click", function () { recordResult(q, true, []); });
    if ($("btn-mark-bad")) $("btn-mark-bad").addEventListener("click", function () { recordResult(q, false, []); });
    if ($("btn-redo-one")) $("btn-redo-one").addEventListener("click", function () { clearAutoTimer(); delete store.records[q.id]; delete ui.multiDraft[q.id]; ST.saveStore(); render(); });
    if ($("btn-retry-wrong")) $("btn-retry-wrong").addEventListener("click", function () {
      clearAutoTimer();
      Object.keys(store.wrongIds).forEach(function (id) { delete store.records[id]; });
      ui.wrongOnly = true; ui.starOnly = false; ui.idx = 0; ST.saveStore(); render();
    });
    if ($("btn-restart-all")) $("btn-restart-all").addEventListener("click", function () { resetAllProgress(true); });
  }

  function renderSheet(list) {
    var box = $("sheet-host");
    if (!ui.sheetOpen) { ui.confirmReset = false; box.innerHTML = ""; return; }
    var prevGrid = box.querySelector(".sheet-grid");
    var prevScroll = prevGrid ? prevGrid.scrollTop : 0;
    var grid = list.map(function (q, i) {
      var rec = store.records[q.id];
      var cls = "cell-btn" + (i === ui.idx ? " cur" : "") + (rec && rec.ok === true ? " ok" : rec && rec.ok === false ? " bad" : "") + (store.starIds[q.id] ? " star" : "");
      return '<button type="button" class="' + cls + '" data-jump="' + i + '">' + (i + 1) + "</button>";
    }).join("");
    var resetCls = ui.confirmReset ? "pill-btn danger" : "pill-btn";
    var resetLabel = ui.confirmReset ? "⚠️ 再次点击确认清零" : "🗑️ 清空进度";
    var autoCls = store.autoNext ? "pill-btn active" : "pill-btn";
    box.innerHTML = '<div class="sheet-backdrop" id="sheet-bg"><div class="sheet">'
      + '<div class="head-row sheet-head"><strong>答题卡（' + list.length + ' 题）</strong><button type="button" id="sheet-close" class="pill-btn">关闭</button></div>'
      + '<div class="sheet-grid">' + grid + '</div>'
      + '<div class="action-row sheet-foot"><button type="button" id="btn-autonext" class="' + autoCls + '">⚡ 答对自动下题：' + (store.autoNext ? "开" : "关") + '</button>'
      + '<button type="button" id="btn-shuffle" class="pill-btn">🔀 随机打乱</button>'
      + '<button type="button" id="btn-reset" class="' + resetCls + '">' + resetLabel + "</button></div></div></div>";
    var nextGrid = box.querySelector(".sheet-grid");
    if (nextGrid && prevScroll > 0) nextGrid.scrollTop = prevScroll;
    $("sheet-bg").addEventListener("click", function (e) { if (e.target.id === "sheet-bg") { ui.sheetOpen = false; render(); } });
    $("sheet-close").addEventListener("click", function () { ui.sheetOpen = false; render(); });
    document.querySelectorAll("[data-jump]").forEach(function (b) {
      b.addEventListener("click", function () { clearAutoTimer(); ui.idx = Number(b.getAttribute("data-jump")); ui.sheetOpen = false; render(); });
    });
    $("btn-autonext").addEventListener("click", function () { store.autoNext = !store.autoNext; ST.saveStore(); render(); });
    $("btn-shuffle").addEventListener("click", function () { clearAutoTimer(); ST.shuffleAtomicOrder(); ui.idx = 0; ui.sheetOpen = false; ST.saveStore(); render(); });
    $("btn-reset").addEventListener("click", function () { if (!ui.confirmReset) { ui.confirmReset = true; render(); return; } resetAllProgress(false); });
  }

  function render() {
    var list = ST.filterQuestions(ui);
    if (ui.idx >= list.length) ui.idx = Math.max(0, list.length - 1);
    renderHeader(list);
    $("btn-prev").disabled = ui.idx <= 0;
    $("btn-next").disabled = ui.idx >= list.length - 1;
    var host = $("card-host");
    if (!list.length) {
      var emptyMsg = ui.wrongOnly ? "当前没有错题，太棒了！" : ui.starOnly ? "当前还没有收藏题目，点击题目右上角「☆ 收藏」即可标记。" : "没有符合筛选条件的题目。";
      host.innerHTML = '<div class="card empty">' + emptyMsg + "</div>";
      renderSheet(list);
      return;
    }
    var q = list[ui.idx];
    if (store.lastId !== q.id) { store.lastId = q.id; ST.saveStore(); }
    var rec = store.records[q.id];
    var starred = Boolean(store.starIds[q.id]);
    var chapBadge = q.chapter ? '<span class="chap-tag">' + esc(q.chapter) + "</span>" : "";
    var wrongTag = q.wasWrong ? '<span class="badge badge-warn">原错题</span>' : "";
    var starBtn = '<button type="button" id="btn-star-one" class="star-btn' + (starred ? " on" : "") + '">' + (starred ? "⭐ 已收藏" : "☆ 收藏") + "</button>";
    var sharedHtml = q.sharedHtml ? '<div class="shared-box">' + q.sharedHtml + "</div>" : "";
    host.innerHTML = '<div class="card">'
      + '<div class="meta-row"><div class="meta-left"><span class="badge">' + esc(q.type) + "</span> " + wrongTag + chapBadge + "</div>" + starBtn + "</div>"
      + sharedHtml + '<div class="q-stem"><b>' + (ui.idx + 1) + ". </b>" + q.stemHtml + "</div>"
      + renderOptions(q, rec) + renderAnswerPanel(q, rec) + "</div>" + renderSummaryCard(list);
    bindCardEvents(q);
    renderSheet(list);
  }

  $("btn-mode").addEventListener("click", function () { clearAutoTimer(); store.mode = store.mode === "study" ? "practice" : "study"; ST.saveStore(); render(); });
  $("btn-wrong").addEventListener("click", function () { clearAutoTimer(); ui.wrongOnly = !ui.wrongOnly; if (ui.wrongOnly) ui.starOnly = false; ui.idx = 0; render(); });
  $("btn-star-filter").addEventListener("click", function () { clearAutoTimer(); ui.starOnly = !ui.starOnly; if (ui.starOnly) ui.wrongOnly = false; ui.idx = 0; render(); });
  $("btn-sheet").addEventListener("click", function () { ui.sheetOpen = true; render(); });
  $("btn-theme").addEventListener("click", function () {
    var dark = document.documentElement.getAttribute("data-theme") === "dark" ||
      (!document.documentElement.getAttribute("data-theme") && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    store.theme = dark ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", store.theme);
    ST.saveStore();
  });
  $("btn-prev").addEventListener("click", function () { clearAutoTimer(); if (ui.idx > 0) { ui.idx -= 1; render(); } });
  $("btn-next").addEventListener("click", function () { clearAutoTimer(); var list = ST.filterQuestions(ui); if (ui.idx < list.length - 1) { ui.idx += 1; render(); } });
  $("search-box").addEventListener("input", function (e) { ui.query = e.target.value || ""; ui.idx = 0; render(); });
  if ($("sel-chapter")) $("sel-chapter").addEventListener("change", function (e) { ui.chapter = e.target.value; ui.idx = 0; render(); });
  if ($("sel-type")) $("sel-type").addEventListener("change", function (e) { ui.type = e.target.value; ui.idx = 0; render(); });

  var touchX = 0, touchY = 0;
  $("card-host").addEventListener("touchstart", function (e) {
    if (e.touches && e.touches.length === 1) { touchX = e.touches[0].clientX; touchY = e.touches[0].clientY; }
  }, { passive: true });
  $("card-host").addEventListener("touchend", function (e) {
    if (!touchX || !e.changedTouches || !e.changedTouches.length) return;
    var dx = e.changedTouches[0].clientX - touchX;
    var dy = Math.abs(e.changedTouches[0].clientY - touchY);
    touchX = 0;
    if (Math.abs(dx) > 55 && dy < 45) {
      if (dx < 0) $("btn-next").click();
      else $("btn-prev").click();
    }
  }, { passive: true });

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
