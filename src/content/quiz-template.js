export const QUIZ_STYLES = `
:root{--bg:#f5f5f7;--card:#fff;--ink:#1d1d1f;--muted:#6e6e73;--line:rgb(60 60 67/12%);--accent:#007aff;--accent-bg:rgb(0 122 255/11%);--ok:#166534;--ok-bg:#eafaf0;--ok-bd:#34c759;--err:#c81e1e;--err-bg:#fef2f2;--err-bd:#ff3b30;--warn:#9a5b00;--warn-bg:#fff8e6;--shared:#f8fafc}
@media (prefers-color-scheme:dark){:root{--bg:#1c1c1e;--card:#2c2c2e;--ink:#f5f5f7;--muted:#98989d;--line:rgb(255 255 255/12%);--accent:#0a84ff;--accent-bg:rgb(10 132 255/20%);--ok:#30d158;--ok-bg:rgb(48 209 88/15%);--ok-bd:#30d158;--err:#ff453a;--err-bg:rgb(255 69 58/15%);--err-bd:#ff453a;--warn:#ffd60a;--warn-bg:rgb(255 214 10/14%);--shared:#242426}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.6 -apple-system,BlinkMacSystemFont,"SF Pro Text","PingFang SC","Microsoft YaHei",sans-serif}
.topbar{position:sticky;top:0;z-index:20;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);background:color-mix(in srgb,var(--bg) 86%,transparent);border-bottom:1px solid var(--line)}
.topbar-in,.wrap{max-width:860px;margin:0 auto;padding:12px 16px}
.head-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
h1{margin:0;font-size:17px;font-weight:700;line-height:1.3}
.stats{display:flex;gap:8px;flex-wrap:wrap;font-size:12px;color:var(--muted);margin-top:6px}
.pill{padding:2px 8px;border-radius:999px;background:var(--card);border:1px solid var(--line);font-variant-numeric:tabular-nums}
.pill.ok{color:var(--ok);border-color:color-mix(in srgb,var(--ok-bd) 45%,transparent)}
.pill.err{color:var(--err);border-color:color-mix(in srgb,var(--err-bd) 45%,transparent)}
.bar{height:5px;border-radius:999px;background:var(--line);overflow:hidden;margin-top:8px}
.bar-fill{height:100%;width:0;background:linear-gradient(90deg,var(--accent),#34c759);transition:width .2s ease}
.ctrl{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:10px}
.seg{display:inline-flex;padding:2px;border-radius:9px;background:var(--line);gap:2px}
.seg button,.btn,select{height:30px;padding:0 10px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--ink);font:500 12.5px/1 inherit;cursor:pointer}
.seg button[aria-pressed="true"]{background:var(--card);font-weight:600;box-shadow:0 1px 2px rgb(0 0 0/12%)}
.btn,select{background:var(--card);border-color:var(--line)}
.btn:hover{border-color:var(--accent);color:var(--accent)}
select{max-width:190px;padding-right:6px}
.wrap{padding-top:14px;padding-bottom:44px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:15px 16px;margin-bottom:12px}
.card-head{display:flex;align-items:center;gap:6px;margin-bottom:8px;flex-wrap:wrap}
.badge{font-size:11.5px;font-weight:600;padding:2px 8px;border-radius:999px;background:var(--accent-bg);color:var(--accent)}
.badge.chap{background:var(--line);color:var(--muted);font-weight:500;max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.badge.warn{background:var(--warn-bg);color:var(--warn)}
.fav{margin-left:auto;border:0;background:transparent;font-size:17px;line-height:1;cursor:pointer;color:var(--muted);padding:2px 4px}
.fav.on{color:#f59e0b}
.shared{margin:0 0 10px;padding:8px 11px;border-left:3px solid #64748b;border-radius:6px;background:var(--shared);font-size:13.5px}
.shared b{color:var(--accent)}
.q-title{margin:0 0 10px;font-size:15.5px;font-weight:500}
.hl{background:var(--err-bg);color:var(--err);font-weight:700;padding:0 3px;border-radius:4px;text-decoration:underline;text-underline-offset:2px}
.q-num{color:var(--accent);font-weight:700;margin-right:4px}
.q-img{display:block;max-width:100%;max-height:280px;margin:8px 0;border-radius:8px;border:1px solid var(--line)}
.opts{display:flex;flex-direction:column;gap:8px}
.opt{display:flex;align-items:flex-start;gap:10px;width:100%;text-align:left;padding:10px 12px;border:1.5px solid var(--line);border-radius:10px;background:transparent;color:var(--ink);font:14.5px/1.5 inherit;cursor:pointer;transition:border-color .12s,background .12s}
.opt:hover:not(:disabled){border-color:var(--accent);background:var(--accent-bg)}
.opt.picked{border-color:var(--accent);background:var(--accent-bg)}
.opt.correct{border-color:var(--ok-bd);background:var(--ok-bg)}
.opt.wrong{border-color:var(--err-bd);background:var(--err-bg)}
.opt-k{flex:0 0 auto;min-width:22px;height:22px;border-radius:999px;display:grid;place-items:center;font-size:12px;font-weight:700;background:var(--line);color:var(--ink)}
.opt.picked .opt-k{background:var(--accent);color:#fff}
.opt.correct .opt-k{background:var(--ok-bd);color:#fff}
.opt.wrong .opt-k{background:var(--err-bd);color:#fff}
.opt-v{flex:1;min-width:0}
.sub-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.act-btn{height:32px;padding:0 13px;border-radius:8px;border:1px solid var(--line);background:var(--bg);color:var(--ink);font:600 13px/1 inherit;cursor:pointer}
.act-btn.primary{background:var(--accent);border-color:var(--accent);color:#fff}
.act-btn.ok{border-color:var(--ok-bd);color:var(--ok);background:var(--ok-bg)}
.act-btn.err{border-color:var(--err-bd);color:var(--err);background:var(--err-bg)}
.ans{margin-top:10px;padding:9px 12px;border-left:3px solid var(--ok-bd);border-radius:8px;background:var(--ok-bg);font-size:13.5px}
.ans.fb{border-left-color:var(--accent);background:var(--accent-bg)}
.ans-tag{font-weight:700;color:var(--ok);margin-right:4px}
.ans.fb .ans-tag{color:var(--accent)}
.empty{text-align:center;padding:42px 16px;color:var(--muted)}
.credit{text-align:center;font-size:12px;color:var(--muted);margin-top:20px}
`;

export const QUIZ_CLIENT_SCRIPT = `
(() => {
  const DATA = JSON.parse(document.getElementById("cx-quiz-data").textContent);
  const KEY = "cx_quiz_v1_" + DATA.storageKey;
  const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } })();
  const state = {
    mode: saved.mode === "study" ? "study" : "quiz",
    filter: "all",
    chapter: "all",
    order: Array.isArray(saved.order) && saved.order.length === DATA.questions.length ? saved.order : DATA.questions.map((_, i) => i),
    answers: saved.answers || {},
    pendingMulti: {},
    revealed: {},
    marks: saved.marks || {},
    favs: saved.favs || {}
  };
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify({ mode: state.mode, order: state.order, answers: state.answers, marks: state.marks, favs: state.favs })); } catch {}
  };
  const isDone = (q) => state.marks[q.id] === "right" || state.marks[q.id] === "wrong";
  const shuffleAtomic = () => {
    const groups = [];
    for (const idx of state.order) {
      const sid = DATA.questions[idx].sharedId;
      const last = groups[groups.length - 1];
      if (sid && last && last.sid === sid) last.idxs.push(idx);
      else groups.push({ sid, idxs: [idx] });
    }
    for (let i = groups.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [groups[i], groups[j]] = [groups[j], groups[i]];
    }
    state.order = groups.flatMap((g) => g.idxs);
    save();
    render();
  };
  const checkMulti = (q) => {
    const picked = [...(state.pendingMulti[q.id] || [])].sort();
    if (!picked.length) return;
    state.answers[q.id] = picked;
    delete state.pendingMulti[q.id];
    const target = [...(q.correctLabels || [])].sort().join(",");
    if (target) state.marks[q.id] = picked.join(",") === target ? "right" : "wrong";
    save();
    render();
  };
  const pickOption = (q, label) => {
    if (state.mode === "study") return;
    if (q.isMulti) {
      if (state.answers[q.id]) return;
      const cur = new Set(state.pendingMulti[q.id] || []);
      if (cur.has(label)) cur.delete(label); else cur.add(label);
      state.pendingMulti[q.id] = [...cur];
      render();
      return;
    }
    if (state.answers[q.id]) return;
    state.answers[q.id] = [label];
    const target = q.correctLabels || [];
    if (target.length) state.marks[q.id] = target.includes(label) ? "right" : "wrong";
    save();
    render();
  };
  const renderStats = () => {
    const total = DATA.questions.length;
    let right = 0, wrong = 0, fav = 0;
    for (const q of DATA.questions) {
      if (state.marks[q.id] === "right") right++;
      else if (state.marks[q.id] === "wrong") wrong++;
      if (state.favs[q.id]) fav++;
    }
    const done = right + wrong;
    const rate = done ? Math.round((right / done) * 100) : 0;
    document.getElementById("cx-stats").innerHTML =
      '<span class="pill">共 ' + total + ' 题</span>' +
      '<span class="pill">已做 ' + done + '/' + total + '</span>' +
      '<span class="pill ok">正确率 ' + rate + '%</span>' +
      '<span class="pill err">错题 ' + wrong + '</span>' +
      (fav ? '<span class="pill">收藏 ' + fav + '</span>' : '');
    document.getElementById("cx-bar").style.width = (total ? Math.round((done / total) * 100) : 0) + "%";
  };
  const getVisible = () => state.order.map((i) => DATA.questions[i]).filter((q) => {
    if (state.chapter !== "all" && q.chapter !== state.chapter) return false;
    if (state.filter === "todo") return !isDone(q);
    if (state.filter === "wrong") return state.marks[q.id] === "wrong" || (!isDone(q) && q.wasWrong);
    if (state.filter === "fav") return Boolean(state.favs[q.id]);
    return true;
  });
  const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const renderCard = (q, displayNo) => {
    const card = document.createElement("article");
    card.className = "card";
    const head = document.createElement("div");
    head.className = "card-head";
    head.innerHTML =
      '<span class="badge">' + esc(q.type) + '</span>' +
      (DATA.chapters.length > 1 && q.chapter ? '<span class="badge chap">' + esc(q.chapter) + '</span>' : '') +
      (q.wasWrong ? '<span class="badge warn">原错题</span>' : '');
    const favBtn = document.createElement("button");
    favBtn.type = "button";
    favBtn.className = "fav" + (state.favs[q.id] ? " on" : "");
    favBtn.textContent = state.favs[q.id] ? "★" : "☆";
    favBtn.title = "收藏题目";
    favBtn.onclick = () => { state.favs[q.id] = !state.favs[q.id]; if (!state.favs[q.id]) delete state.favs[q.id]; save(); render(); };
    head.append(favBtn);
    card.append(head);

    if (q.sharedHtml) {
      const sh = document.createElement("div");
      sh.className = "shared";
      sh.innerHTML = "<b>【共用材料】</b>" + q.sharedHtml;
      card.append(sh);
    }
    const title = document.createElement("div");
    title.className = "q-title";
    title.innerHTML = '<span class="q-num">' + displayNo + '.</span>' + q.titleHtml;
    card.append(title);

    const submitted = state.answers[q.id];
    const pending = state.pendingMulti[q.id] || [];
    const showAns = state.mode === "study" || Boolean(submitted) || Boolean(state.revealed[q.id]);

    if (q.options.length) {
      const list = document.createElement("div");
      list.className = "opts";
      for (const opt of q.options) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "opt";
        const isPicked = submitted ? submitted.includes(opt.label) : pending.includes(opt.label);
        const isCorrect = (q.correctLabels || []).includes(opt.label);
        if (showAns && isCorrect) btn.classList.add("correct");
        else if (submitted && isPicked && !isCorrect) btn.classList.add("wrong");
        else if (isPicked) btn.classList.add("picked");
        btn.disabled = state.mode === "study" || Boolean(submitted);
        btn.innerHTML = '<span class="opt-k">' + opt.label + '</span><span class="opt-v">' + opt.html + '</span>';
        btn.onclick = () => pickOption(q, opt.label);
        list.append(btn);
      }
      card.append(list);
      if (state.mode === "quiz" && q.isMulti && !submitted) {
        const act = document.createElement("div");
        act.className = "sub-actions";
        const okBtn = document.createElement("button");
        okBtn.type = "button";
        okBtn.className = "act-btn primary";
        okBtn.textContent = "确认作答（多选）";
        okBtn.disabled = !pending.length;
        okBtn.onclick = () => checkMulti(q);
        act.append(okBtn);
        card.append(act);
      }
    } else if (state.mode === "quiz") {
      const act = document.createElement("div");
      act.className = "sub-actions";
      if (!showAns) {
        const rev = document.createElement("button");
        rev.type = "button";
        rev.className = "act-btn primary";
        rev.textContent = "显示参考答案";
        rev.onclick = () => { state.revealed[q.id] = true; render(); };
        act.append(rev);
      } else {
        const rBtn = document.createElement("button");
        rBtn.type = "button";
        rBtn.className = "act-btn" + (state.marks[q.id] === "right" ? " ok" : "");
        rBtn.textContent = "✓ 我答对了";
        rBtn.onclick = () => { state.marks[q.id] = "right"; save(); render(); };
        const wBtn = document.createElement("button");
        wBtn.type = "button";
        wBtn.className = "act-btn" + (state.marks[q.id] === "wrong" ? " err" : "");
        wBtn.textContent = "✕ 记入错题";
        wBtn.onclick = () => { state.marks[q.id] = "wrong"; save(); render(); };
        act.append(rBtn, wBtn);
      }
      card.append(act);
    }

    if (showAns && q.answerHtml) {
      const ans = document.createElement("div");
      ans.className = "ans" + (q.isFallback ? " fb" : "");
      ans.innerHTML = '<span class="ans-tag">' + (q.isFallback ? "参考答案：" : "正确答案：") + '</span>' + q.answerHtml;
      card.append(ans);
    }
    return card;
  };
  const render = () => {
    renderStats();
    document.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === state.mode)));
    document.querySelectorAll("[data-filter]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.filter === state.filter)));
    const box = document.getElementById("cx-list");
    const visible = getVisible();
    if (!visible.length) {
      box.innerHTML = '<div class="empty">当前筛选条件下暂无题目。</div>';
      return;
    }
    const frag = document.createDocumentFragment();
    visible.forEach((q, idx) => frag.append(renderCard(q, idx + 1)));
    box.replaceChildren(frag);
  };
  document.querySelectorAll("[data-mode]").forEach((b) => { b.onclick = () => { state.mode = b.dataset.mode; save(); render(); }; });
  document.querySelectorAll("[data-filter]").forEach((b) => { b.onclick = () => { state.filter = b.dataset.filter; render(); }; });
  const chapSel = document.getElementById("cx-chap");
  if (chapSel) chapSel.onchange = () => { state.chapter = chapSel.value; render(); };
  document.getElementById("cx-shuffle").onclick = shuffleAtomic;
  document.getElementById("cx-reset").onclick = () => {
    if (!confirm("确定清空当前刷题进度与错题记录吗？")) return;
    state.answers = {}; state.pendingMulti = {}; state.revealed = {}; state.marks = {};
    save(); render();
  };
  render();
})();
`;
