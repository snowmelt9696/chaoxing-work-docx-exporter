export const USERSCRIPT_STYLES = `
:host {
  all: initial;
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Microsoft YaHei", sans-serif;
  color: #1d1d1f;
}
* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
button:focus-visible, summary:focus-visible, input:focus-visible { outline: 2px solid #0a84ff; outline-offset: 1px; }
.cx-fab {
  position: fixed;
  right: 16px;
  bottom: calc(18px + env(safe-area-inset-bottom, 0px));
  z-index: 2147483640;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 40px;
  padding: 0 15px;
  border: 0;
  border-radius: 999px;
  background: linear-gradient(145deg, #0a84ff, #0071e3);
  color: #fff;
  font: 600 13px/1 inherit;
  box-shadow: 0 6px 18px rgb(0 113 227 / 34%);
  cursor: pointer;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}
.cx-fab.dragging { opacity: 0.85; transform: scale(1.03); }
.cx-fab:active:not(.dragging) { transform: scale(0.97); }
.cx-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2147483645;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: rgb(0 0 0 / 42%);
  padding: 12px;
}
@media (min-width: 640px) {
  .cx-backdrop { align-items: center; }
}
.cx-sheet {
  width: 100%;
  max-width: 440px;
  max-height: 86vh;
  max-height: 86dvh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  background: #f5f5f7;
  box-shadow: 0 16px 40px rgb(0 0 0 / 26%);
}
.cx-sheet-body {
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 16px 16px calc(16px + env(safe-area-inset-bottom, 0px));
  scrollbar-width: thin;
  scrollbar-color: rgb(60 60 67 / 24%) transparent;
}
.cx-sheet-body::-webkit-scrollbar, .cx-list::-webkit-scrollbar { width: 6px; }
.cx-sheet-body::-webkit-scrollbar-track, .cx-list::-webkit-scrollbar-track { background: transparent; }
.cx-sheet-body::-webkit-scrollbar-thumb, .cx-list::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: rgb(60 60 67 / 24%);
}
.cx-sheet-body::-webkit-scrollbar-thumb:hover, .cx-list::-webkit-scrollbar-thumb:hover {
  background: rgb(60 60 67 / 40%);
}
.cx-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}
.cx-title { margin: 0; font-size: 16px; font-weight: 700; color: #1d1d1f; }
.cx-sub { margin: 3px 0 0; font-size: 12px; color: #6e6e73; word-break: break-all; }
.cx-close {
  width: 30px;
  height: 30px;
  border: 0;
  border-radius: 999px;
  background: rgb(118 118 128 / 14%);
  color: #3a3a3c;
  font-size: 16px;
  cursor: pointer;
  flex-shrink: 0;
}
.cx-card {
  margin-bottom: 10px;
  padding: 12px;
  border: 1px solid rgb(60 60 67 / 11%);
  border-radius: 12px;
  background: #fff;
}
.cx-label { display: block; margin-bottom: 6px; font-size: 12px; font-weight: 600; color: #6e6e73; }
.cx-seg {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 3px;
  padding: 3px;
  border-radius: 9px;
  background: rgb(118 118 128 / 12%);
  margin-bottom: 10px;
}
.cx-seg-2 { grid-template-columns: repeat(2, 1fr); }
.cx-seg-5 { grid-template-columns: repeat(6, 1fr); }
.cx-seg-5 button:nth-child(-n + 2) { grid-column: span 3; }
.cx-seg-5 button:nth-child(n + 3) { grid-column: span 2; }
.cx-quick-row { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; margin-top: 8px; }
.cx-quick-btn {
  height: 32px;
  border: 1px solid rgb(60 60 67 / 15%);
  border-radius: 8px;
  background: #fff;
  color: #3a3a3c;
  font: 500 12px/1 inherit;
  cursor: pointer;
}
.cx-quick-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.cx-quick-accent { grid-column: span 2; border-color: rgb(0 122 255 / 35%); background: rgb(0 122 255 / 9%); color: #0071e3; font-weight: 600; }
.cx-type-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.cx-type-chip {
  height: 26px;
  padding: 0 9px;
  border: 1px solid rgb(60 60 67 / 16%);
  border-radius: 999px;
  background: transparent;
  color: #6e6e73;
  font: 500 11.5px/1 inherit;
  cursor: pointer;
}
.cx-type-chip[aria-pressed="true"] {
  border-color: #007aff;
  background: rgb(0 122 255 / 12%);
  color: #0071e3;
  font-weight: 600;
}
.cx-seg button {
  height: 32px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: #3a3a3c;
  font: 500 12px/1 inherit;
  cursor: pointer;
}
.cx-seg button[aria-checked="true"] {
  background: #fff;
  color: #1d1d1f;
  font-weight: 600;
  box-shadow: 0 1px 3px rgb(0 0 0 / 12%);
}
.cx-check {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  font-size: 12.5px;
  color: #1d1d1f;
  cursor: pointer;
}
.cx-pills { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; margin-top: 6px; }
.cx-pill { display: flex; align-items: center; gap: 6px; min-height: 30px; padding: 5px 9px; border: 1px solid rgb(60 60 67 / 14%); border-radius: 8px; background: #f8f8fa; color: #3a3a3c; font-size: 12px; cursor: pointer; user-select: none; transition: border-color 120ms ease, background 120ms ease, color 120ms ease; }
.cx-pill input { margin: 0; accent-color: #007aff; flex-shrink: 0; }
.cx-pill.on { border-color: #007aff; background: rgb(0 122 255 / 11%); color: #0071e3; font-weight: 600; }
.cx-pill.off { opacity: 0.48; cursor: not-allowed; }
.cx-pill span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cx-more { margin-top: 10px; border-top: 1px solid rgb(60 60 67 / 10%); padding-top: 8px; }
.cx-more summary { display: flex; align-items: center; justify-content: space-between; list-style: none; cursor: pointer; font-size: 12px; font-weight: 600; color: #6e6e73; user-select: none; }
.cx-more summary::-webkit-details-marker { display: none; }
.cx-more-meta { display: inline-flex; align-items: center; gap: 5px; font-weight: 500; }
.cx-more-badge { padding: 1px 6px; border-radius: 999px; background: rgb(0 122 255 / 12%); color: #0071e3; font-size: 11px; font-weight: 600; }
.cx-more-arrow { transition: transform 140ms ease; font-size: 11px; }
.cx-more[open] .cx-more-arrow { transform: rotate(180deg); }
.cx-more-body { margin-top: 8px; }
.cx-list {
  max-height: 220px;
  overflow-y: auto;
  border: 1px solid rgb(60 60 67 / 10%);
  border-radius: 10px;
  background: #fff;
  margin-bottom: 10px;
  scrollbar-width: thin;
  scrollbar-color: rgb(60 60 67 / 24%) transparent;
}
.cx-pill:active:not(.off), .cx-btn:active:not(:disabled), .cx-quick-btn:active:not(:disabled) { transform: scale(0.985); }
.cx-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 10px;
  border-bottom: 1px solid rgb(60 60 67 / 8%);
  font-size: 12.5px;
  transition: background 100ms ease;
}
.cx-row:hover:not(.disabled) { background: rgb(0 122 255 / 5%); }
.cx-row:last-child { border-bottom: 0; }
.cx-row.disabled { opacity: 0.5; }
.cx-row-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cx-row-status { font-size: 11px; color: #6e6e73; flex-shrink: 0; }
.cx-row-status.done { color: #166534; }
.cx-row-status.err { color: #d70015; }
.cx-bar { height: 6px; border-radius: 999px; background: #e5e5ea; overflow: hidden; margin-top: 6px; }
.cx-bar-fill { height: 100%; width: 0%; background: linear-gradient(90deg, #0a84ff, #34c759); transition: width 160ms ease; }
.cx-status { min-height: 18px; margin: 8px 2px; font-size: 12px; color: #6e6e73; line-height: 1.45; }
.cx-status.err { color: #d70015; }
.cx-actions { display: flex; gap: 8px; }
.cx-btn {
  flex: 1;
  height: 40px;
  border: 0;
  border-radius: 10px;
  background: #007aff;
  color: #fff;
  font: 600 14px/1 inherit;
  cursor: pointer;
}
.cx-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.cx-btn-sec { background: #e5e5ea; color: #1d1d1f; flex: 0 0 auto; padding: 0 14px; font-size: 13px; }
.cx-toolbar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-bottom: 8px; }
.cx-search {
  width: 100%;
  height: 34px;
  padding: 0 11px;
  margin-bottom: 8px;
  border: 1px solid rgb(60 60 67 / 16%);
  border-radius: 9px;
  background: #fff;
  color: #1d1d1f;
  font: 400 13px/1 inherit;
  outline: none;
}
.cx-search:focus { border-color: #007aff; }
.cx-warn {
  margin-bottom: 10px;
  padding: 9px 11px;
  border-radius: 10px;
  background: #fff8e6;
  border: 1px solid #f5d08a;
  color: #9a5b00;
  font-size: 12px;
  line-height: 1.45;
}
.cx-empty { padding: 18px 12px; text-align: center; font-size: 12.5px; color: #8e8e93; }
.cx-chip {
  height: 28px;
  padding: 0 10px;
  border: 1px solid rgb(60 60 67 / 16%);
  border-radius: 7px;
  background: #fff;
  color: #1d1d1f;
  font: 500 12px/1 inherit;
  cursor: pointer;
}
.cx-credit { margin-top: 10px; text-align: center; font-size: 11px; color: #8e8e93; }
@media (prefers-color-scheme: dark) {
  :host { color: #f5f5f7; }
  .cx-sheet { background: #1c1c1e; box-shadow: 0 18px 46px rgb(0 0 0 / 55%); }
  .cx-title, .cx-check, .cx-seg button[aria-checked="true"] { color: #f5f5f7; }
  .cx-sub, .cx-label, .cx-status, .cx-row-status { color: #98989d; }
  .cx-close, .cx-btn-sec { background: #3a3a3c; color: #f5f5f7; }
  .cx-card, .cx-list { background: #2c2c2e; border-color: rgb(255 255 255 / 10%); }
  .cx-seg { background: rgb(255 255 255 / 10%); }
  .cx-seg button { color: #aeaeb2; }
  .cx-seg button[aria-checked="true"] { background: #3a3a3c; }
  .cx-row { border-bottom-color: rgb(255 255 255 / 8%); }
  .cx-row:hover:not(.disabled) { background: rgb(10 132 255 / 12%); }
  .cx-row-status.done { color: #30d158; }
  .cx-row-status.err, .cx-status.err { color: #ff453a; }
  .cx-search, .cx-chip, .cx-quick-btn { background: #2c2c2e; border-color: rgb(255 255 255 / 15%); color: #f5f5f7; }
  .cx-quick-accent { border-color: rgb(10 132 255 / 45%); background: rgb(10 132 255 / 18%); color: #64d2ff; }
  .cx-type-chip { border-color: rgb(255 255 255 / 16%); color: #aeaeb2; }
  .cx-type-chip[aria-pressed="true"] { border-color: #0a84ff; background: rgb(10 132 255 / 22%); color: #64d2ff; }
  .cx-pill { background: #343438; border-color: rgb(255 255 255 / 14%); color: #d1d1d6; }
  .cx-pill.on { border-color: #0a84ff; background: rgb(10 132 255 / 22%); color: #64d2ff; }
  .cx-more { border-top-color: rgb(255 255 255 / 10%); }
  .cx-more summary { color: #98989d; }
  .cx-more-badge { background: rgb(10 132 255 / 24%); color: #64d2ff; }
  .cx-warn { background: rgb(255 214 10 / 12%); border-color: rgb(255 214 10 / 35%); color: #ffd60a; }
  .cx-bar { background: #3a3a3c; }
  .cx-sheet-body::-webkit-scrollbar-thumb, .cx-list::-webkit-scrollbar-thumb { background: rgb(255 255 255 / 22%); }
}
`;
