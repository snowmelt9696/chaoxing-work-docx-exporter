export const QUIZ_HTML_STYLES = `
:root {
  --bg: #f4f6f9; --card: #ffffff; --ink: #1d1d1f; --muted: #6e6e73;
  --border: rgba(60, 60, 67, 0.14); --accent: #0071e3; --accent-soft: rgba(0, 113, 227, 0.11);
  --ok: #15803d; --ok-bg: #ecfdf5; --ok-bd: #86efac;
  --bad: #c81e1e; --bad-bg: #fef2f2; --bad-bd: #fca5a5;
  --shared-bg: #f8fafc; --table-head: #f1f5f9;
}
:root[data-theme="dark"] {
  --bg: #111317; --card: #1c1f26; --ink: #f3f4f6; --muted: #9ca3af;
  --border: rgba(255, 255, 255, 0.12); --accent: #3b9eff; --accent-soft: rgba(59, 158, 255, 0.18);
  --ok: #4ade80; --ok-bg: rgba(34, 197, 94, 0.14); --ok-bd: rgba(74, 222, 128, 0.45);
  --bad: #f87171; --bad-bg: rgba(239, 68, 68, 0.16); --bad-bd: rgba(248, 113, 113, 0.48);
  --shared-bg: #232833; --table-head: #272d3a;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --bg: #111317; --card: #1c1f26; --ink: #f3f4f6; --muted: #9ca3af;
    --border: rgba(255, 255, 255, 0.12); --accent: #3b9eff; --accent-soft: rgba(59, 158, 255, 0.18);
    --ok: #4ade80; --ok-bg: rgba(34, 197, 94, 0.14); --ok-bd: rgba(74, 222, 128, 0.45);
    --bad: #f87171; --bad-bg: rgba(239, 68, 68, 0.16); --bad-bd: rgba(248, 113, 113, 0.48);
    --shared-bg: #232833; --table-head: #272d3a;
  }
}
* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
body {
  margin: 0; background: var(--bg); color: var(--ink);
  font: 15px/1.65 -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
  padding-bottom: calc(82px + env(safe-area-inset-bottom, 0px));
}
.topbar {
  position: sticky; top: 0; z-index: 20; background: var(--card);
  border-bottom: 1px solid var(--border); padding: 10px 14px;
}
.top-prog { position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: transparent; overflow: hidden; }
.top-prog-fill { height: 100%; width: 0%; background: linear-gradient(90deg, var(--accent), var(--ok)); transition: width 220ms ease; }
.topbar-inner, .wrap, .footbar-inner { max-width: 780px; margin: 0 auto; }
.head-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.deck-title { margin: 0; font-size: 15.5px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.stat-line { font-size: 12px; color: var(--muted); margin-top: 2px; font-variant-numeric: tabular-nums; }
.tools { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; align-items: center; }
.pill-btn, .sel, .search-box {
  height: 30px; border: 1px solid var(--border); border-radius: 8px;
  background: var(--card); color: var(--ink); font: 500 12.5px/1 inherit; padding: 0 10px;
}
.pill-btn { cursor: pointer; display: inline-flex; align-items: center; gap: 4px; }
.pill-btn.active { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.pill-btn.danger { border-color: var(--bad-bd); background: var(--bad-bg); color: var(--bad); font-weight: 600; }
.summary-card {
  margin-top: 12px; padding: 14px 16px; border-radius: 14px;
  border: 1px solid var(--ok-bd); background: var(--card); text-align: center;
}
.summary-score { font-size: 24px; font-weight: 800; color: var(--accent); margin: 4px 0; font-variant-numeric: tabular-nums; }
.summary-card .action-row { justify-content: center; }
.answer-head-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 4px; }
.mini-link { border: 0; background: transparent; color: var(--accent); font: 600 12px/1 inherit; cursor: pointer; padding: 2px 4px; }
.search-box { flex: 1; min-width: 120px; outline: none; }
.search-box:focus, .sel:focus { border-color: var(--accent); }
.wrap { padding: 14px; }
.card {
  background: var(--card); border: 1px solid var(--border); border-radius: 14px;
  padding: 16px; box-shadow: 0 4px 16px rgba(0, 0, 0, 0.04);
}
.meta-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; font-size: 12px; color: var(--muted); }
.meta-left { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0; }
.chap-tag { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 220px; }
.star-btn {
  flex: 0 0 auto; height: 26px; padding: 0 9px; border: 1px solid var(--border); border-radius: 999px;
  background: transparent; color: var(--muted); font: 500 12px/1 inherit; cursor: pointer;
}
.star-btn.on { border-color: #f59e0b; background: rgba(245, 158, 11, 0.14); color: #d97706; font-weight: 600; }
.badge { display: inline-block; padding: 2px 8px; border-radius: 999px; background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.badge-warn { background: var(--bad-bg); color: var(--bad); }
.shared-box {
  margin-bottom: 12px; padding: 10px 12px; border-radius: 10px;
  border-left: 3px solid var(--accent); background: var(--shared-bg); font-size: 14px;
}
.q-stem { font-size: 16px; font-weight: 500; margin: 0 0 12px; word-break: break-word; }
.kw { color: var(--bad); font-weight: 700; text-decoration: underline; text-underline-offset: 2px; }
.q-img { display: block; max-width: 100%; max-height: 300px; object-fit: contain; margin: 8px 0; border-radius: 6px; }
.q-table { width: 100%; border-collapse: collapse; margin: 8px 0; font-size: 13.5px; }
.q-table th, .q-table td { border: 1px solid var(--border); padding: 5px 8px; text-align: left; }
.q-table th { background: var(--table-head); font-weight: 600; }
.opts { display: flex; flex-direction: column; gap: 8px; }
.opt-btn {
  display: flex; align-items: flex-start; gap: 10px; width: 100%; text-align: left;
  padding: 11px 12px; border: 1px solid var(--border); border-radius: 10px;
  background: var(--card); color: var(--ink); font: inherit; cursor: pointer; transition: all 120ms ease;
}
.opt-btn:hover:not(:disabled) { border-color: var(--accent); }
.opt-btn.picked { border-color: var(--accent); background: var(--accent-soft); }
.opt-btn.correct { border-color: var(--ok-bd); background: var(--ok-bg); color: var(--ok); font-weight: 600; }
.opt-btn.wrong { border-color: var(--bad-bd); background: var(--bad-bg); color: var(--bad); }
.opt-key {
  flex: 0 0 auto; width: 24px; height: 24px; border-radius: 999px;
  border: 1px solid var(--border); display: inline-flex; align-items: center; justify-content: center;
  font-size: 12.5px; font-weight: 700; margin-top: 1px;
}
.opt-btn.picked .opt-key { border-color: var(--accent); background: var(--accent); color: #fff; }
.opt-btn.correct .opt-key { border-color: var(--ok); background: var(--ok); color: #fff; }
.opt-btn.wrong .opt-key { border-color: var(--bad); background: var(--bad); color: #fff; }
.opt-body { flex: 1; min-width: 0; word-break: break-word; }
.action-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.primary-btn {
  height: 38px; padding: 0 18px; border: 0; border-radius: 9px;
  background: var(--accent); color: #fff; font: 600 14px/1 inherit; cursor: pointer;
}
.primary-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.answer-box {
  margin-top: 14px; padding: 11px 13px; border-radius: 10px;
  border-left: 3px solid var(--ok); background: var(--ok-bg); font-size: 14.5px;
}
.answer-box.bad { border-left-color: var(--bad); background: var(--bad-bg); }
.answer-head { font-weight: 700; margin-bottom: 4px; color: var(--ok); }
.answer-box.bad .answer-head { color: var(--bad); }
.footbar {
  position: fixed; left: 0; right: 0; bottom: 0; z-index: 20;
  background: var(--card); border-top: 1px solid var(--border);
  padding: 10px 14px calc(10px + env(safe-area-inset-bottom, 0px));
}
.footbar-inner { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.nav-btn {
  flex: 1; max-width: 160px; height: 40px; border: 1px solid var(--border); border-radius: 10px;
  background: var(--card); color: var(--ink); font: 600 14px/1 inherit; cursor: pointer;
}
.nav-btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
.nav-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.sheet-backdrop {
  position: fixed; inset: 0; z-index: 40; background: rgba(0, 0, 0, 0.46);
  display: flex; align-items: flex-end; justify-content: center; padding: 12px;
}
@media (min-width: 640px) { .sheet-backdrop { align-items: center; } }
.sheet {
  width: 100%; max-width: 560px; max-height: 78dvh; overflow: hidden;
  display: flex; flex-direction: column;
  background: var(--card); border-radius: 16px; padding: 14px 16px;
}
.sheet-head { flex: 0 0 auto; padding-bottom: 10px; border-bottom: 1px solid var(--border); }
.sheet-grid {
  flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain;
  display: grid; grid-template-columns: repeat(auto-fill, minmax(40px, 1fr));
  align-content: start; gap: 7px; padding: 12px 2px;
}
.sheet-foot { flex: 0 0 auto; padding-top: 10px; border-top: 1px solid var(--border); margin-top: 0; }
.cell-btn {
  height: 36px; border: 1px solid var(--border); border-radius: 8px;
  background: var(--card); color: var(--ink); font: 600 13px/1 inherit; cursor: pointer;
}
.cell-btn.cur { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent-soft); }
.cell-btn.ok { background: var(--ok-bg); border-color: var(--ok-bd); color: var(--ok); }
.cell-btn.bad { background: var(--bad-bg); border-color: var(--bad-bd); color: var(--bad); }
.cell-btn.star { box-shadow: inset 0 0 0 2px #f59e0b; }
.empty { text-align: center; padding: 42px 16px; color: var(--muted); }
.credit { text-align: center; font-size: 11.5px; color: var(--muted); margin-top: 14px; }
`;
