export const QUIZ_HTML_STATE = `
(function () {
  var DATA = window.__CX_QUIZ_DATA__;
  if (!DATA || !Array.isArray(DATA.questions)) return;
  var QS = DATA.questions;
  var SKEY = DATA.storageKey || "cx_quiz_v1";
  var store = {
    records: {},
    wrongIds: {},
    starIds: {},
    order: QS.map(function (_, i) { return i; }),
    mode: "practice",
    autoNext: false,
    theme: "",
    lastId: ""
  };

  function loadStore() {
    try {
      var raw = localStorage.getItem(SKEY);
      if (!raw) return;
      var p = JSON.parse(raw);
      if (!p || typeof p !== "object") return;
      if (p.records && typeof p.records === "object") store.records = p.records;
      if (p.wrongIds && typeof p.wrongIds === "object") store.wrongIds = p.wrongIds;
      if (p.starIds && typeof p.starIds === "object") store.starIds = p.starIds;
      if (Array.isArray(p.order) && p.order.length === QS.length) store.order = p.order;
      if (p.mode === "study" || p.mode === "practice") store.mode = p.mode;
      if (typeof p.autoNext === "boolean") store.autoNext = p.autoNext;
      if (p.theme === "dark" || p.theme === "light") store.theme = p.theme;
      if (typeof p.lastId === "string") store.lastId = p.lastId;
    } catch (_) {}
  }
  function saveStore() {
    try { localStorage.setItem(SKEY, JSON.stringify(store)); } catch (_) {}
  }

  function shuffleAtomicOrder() {
    var blocks = [];
    for (var i = 0; i < QS.length; i += 1) {
      var sh = QS[i].sharedHtml || "";
      if (sh && blocks.length && (QS[blocks[blocks.length - 1][0]].sharedHtml || "") === sh) {
        blocks[blocks.length - 1].push(i);
      } else {
        blocks.push([i]);
      }
    }
    for (var b = blocks.length - 1; b > 0; b -= 1) {
      var j = Math.floor(Math.random() * (b + 1));
      var tmp = blocks[b]; blocks[b] = blocks[j]; blocks[j] = tmp;
    }
    var next = [];
    blocks.forEach(function (blk) { blk.forEach(function (idx) { next.push(idx); }); });
    store.order = next;
  }

  function filterQuestions(ui) {
    var kw = ui.query.trim().toLowerCase();
    return store.order.map(function (i) { return QS[i]; }).filter(function (q) {
      if (ui.wrongOnly && !store.wrongIds[q.id]) return false;
      if (ui.starOnly && !store.starIds[q.id]) return false;
      if (ui.chapter && q.chapter !== ui.chapter) return false;
      if (ui.type && q.type !== ui.type) return false;
      if (kw && q.plain.indexOf(kw) === -1) return false;
      return true;
    });
  }

  function computeStats() {
    var done = 0, okCount = 0;
    for (var k in store.records) {
      if (Object.prototype.hasOwnProperty.call(store.records, k) && store.records[k].ok !== null) {
        done += 1;
        if (store.records[k].ok) okCount += 1;
      }
    }
    return {
      total: QS.length,
      done: done,
      okCount: okCount,
      wrongCount: Object.keys(store.wrongIds).length,
      starCount: Object.keys(store.starIds).length,
      rate: done ? Math.round((okCount / done) * 100) + "%" : "--",
      pct: QS.length ? Math.round((done / QS.length) * 100) : 0
    };
  }

  loadStore();
  if (store.theme) document.documentElement.setAttribute("data-theme", store.theme);
  window.__CX_QUIZ_STATE__ = {
    QS: QS,
    store: store,
    saveStore: saveStore,
    shuffleAtomicOrder: shuffleAtomicOrder,
    filterQuestions: filterQuestions,
    computeStats: computeStats
  };
})();
`;
