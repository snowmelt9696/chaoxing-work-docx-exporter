import tableData from "./cxsecret-table.json" with { type: "json" };

const ENTRY_BYTES = 6;
const MIN_MATCH_HITS = 4;
const MAX_FONT_CACHE_ENTRIES = 16;
const FONT_DATA_URI_PATTERN =
  /data:(?:application\/(?:x-)?font-ttf|font\/ttf|application\/octet-stream)[^)'"]*base64,([A-Za-z0-9+/=\s]+)/gi;
const SECRET_NODE_SELECTOR = ".font-cxsecret, [style*='font-cxsecret']";
const TEXT_NODE_TYPE = 3;
const fontDecodeCache = new Map();

const B64_LOOKUP = (() => {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const arr = new Int16Array(128).fill(-1);
  for (let i = 0; i < chars.length; i += 1) arr[chars.charCodeAt(i)] = i;
  return arr;
})();

export function decodeBase64Bytes(input) {
  const raw = String(input ?? "");
  const out = new Uint8Array(((raw.length * 3) >> 2) + 4);
  let bits = 0, acc = 0, len = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    const val = code < 128 ? B64_LOOKUP[code] : -1;
    if (val < 0) continue;
    acc = (acc << 6) | val;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[len++] = (acc >> bits) & 0xff;
    }
  }
  return out.subarray(0, len);
}

const rotl32 = (v, s) => ((v << s) | (v >>> (32 - s))) >>> 0;

export function sha1FirstWord(bytes) {
  const n = bytes.length;
  const padded = new Uint8Array((((n + 8) >> 6) + 1) << 6);
  padded.set(bytes);
  padded[n] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor((n * 8) / 0x100000000));
  view.setUint32(padded.length - 4, (n * 8) >>> 0);

  let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
  const w = new Uint32Array(80);
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 80; i += 1) w[i] = rotl32(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
    let a = h0, b = h1, c = h2, d = h3, e = h4;
    for (let i = 0; i < 80; i += 1) {
      const f = i < 20 ? (b & c) | (~b & d) : i < 40 ? b ^ c ^ d : i < 60 ? (b & c) | (b & d) | (c & d) : b ^ c ^ d;
      const k = i < 20 ? 0x5a827999 : i < 40 ? 0x6ed9eba1 : i < 60 ? 0x8f1bbcdc : 0xca62c1d6;
      const t = (rotl32(a, 5) + f + e + k + w[i]) >>> 0;
      e = d; d = c; c = rotl32(b, 30); b = a; a = t;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0;
  }
  return h0;
}

let cachedIndex = null;
function getGlyphIndexTable() {
  return (cachedIndex ??= decodeBase64Bytes(tableData?.b64 ?? ""));
}

export function findCodePointByHash(table, hash32) {
  let lo = 0, hi = Math.floor(table.length / ENTRY_BYTES) - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const p = mid * ENTRY_BYTES;
    const key = ((table[p] << 24) | (table[p + 1] << 16) | (table[p + 2] << 8) | table[p + 3]) >>> 0;
    if (key === hash32) return (table[p + 4] << 8) | table[p + 5];
    if (key < hash32) lo = mid + 1;
    else hi = mid - 1;
  }
  return 0;
}

const readTag4 = (v, p) => String.fromCharCode(v.getUint8(p), v.getUint8(p + 1), v.getUint8(p + 2), v.getUint8(p + 3));

function readSfntTables(bytes) {
  if (bytes.byteLength < 12) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const base = readTag4(view, 0) === "ttcf" ? (bytes.byteLength >= 16 ? view.getUint32(12) : -1) : 0;
  if (base < 0 || base + 12 > bytes.byteLength) return null;
  const tables = new Map();
  const count = view.getUint16(base + 4);
  for (let i = 0; i < count; i += 1) {
    const pos = base + 12 + i * 16;
    if (pos + 16 > bytes.byteLength) break;
    tables.set(readTag4(view, pos), { offset: view.getUint32(pos + 8), length: view.getUint32(pos + 12) });
  }
  return { view, tables };
}

function readLocaOffsets(view, locaPos, glyphCount, format) {
  const total = glyphCount + 1;
  const step = format === 0 ? 2 : 4;
  if (locaPos + total * step > view.byteLength) return null;
  const offsets = new Uint32Array(total);
  for (let i = 0; i < total; i += 1) {
    offsets[i] = format === 0 ? view.getUint16(locaPos + i * 2) * 2 : view.getUint32(locaPos + i * 4);
  }
  return offsets;
}

function parseCmapFormat4(view, start, map) {
  const segCount = view.getUint16(start + 6) >> 1;
  const endBase = start + 14;
  const startBase = endBase + segCount * 2 + 2;
  const deltaBase = startBase + segCount * 2;
  const rangeBase = deltaBase + segCount * 2;
  if (rangeBase + segCount * 2 > view.byteLength) return;
  for (let i = 0; i < segCount; i += 1) {
    const first = view.getUint16(startBase + i * 2);
    const last = view.getUint16(endBase + i * 2);
    if (first === 0xffff) continue;
    const delta = view.getInt16(deltaBase + i * 2);
    const rangeOff = view.getUint16(rangeBase + i * 2);
    for (let cp = first; cp <= last && cp !== 0xffff; cp += 1) {
      if (map.has(cp)) continue;
      let gid = 0;
      if (rangeOff === 0) gid = (cp + delta) & 0xffff;
      else {
        const ptr = rangeBase + i * 2 + rangeOff + (cp - first) * 2;
        if (ptr + 2 <= view.byteLength) {
          gid = view.getUint16(ptr);
          if (gid !== 0) gid = (gid + delta) & 0xffff;
        }
      }
      if (gid !== 0) map.set(cp, gid);
    }
  }
}

function parseCmapFormat12(view, start, map) {
  const groups = view.getUint32(start + 12);
  for (let i = 0; i < groups; i += 1) {
    const pos = start + 16 + i * 12;
    if (pos + 12 > view.byteLength) break;
    const first = view.getUint32(pos), last = view.getUint32(pos + 4), startGid = view.getUint32(pos + 8);
    for (let cp = first; cp <= last; cp += 1) if (!map.has(cp)) map.set(cp, startGid + (cp - first));
  }
}

function readCmap(view, cmapPos) {
  const map = new Map();
  if (cmapPos + 4 > view.byteLength) return map;
  const subCount = view.getUint16(cmapPos + 2);
  const subs = [];
  for (let i = 0; i < subCount; i += 1) {
    const pos = cmapPos + 4 + i * 8;
    if (pos + 8 > view.byteLength) break;
    const pid = view.getUint16(pos), eid = view.getUint16(pos + 2);
    const rank = pid === 3 && eid === 1 ? 0 : pid === 3 && eid === 10 ? 1 : 2;
    subs.push({ rank, offset: cmapPos + view.getUint32(pos + 4) });
  }
  subs.sort((a, b) => a.rank - b.rank);
  for (const sub of subs) {
    if (sub.offset + 2 > view.byteLength) continue;
    const fmt = view.getUint16(sub.offset);
    if (fmt === 4) parseCmapFormat4(view, sub.offset, map);
    else if (fmt === 12) parseCmapFormat12(view, sub.offset, map);
  }
  return map;
}

function buildFontCacheKey(bytes) {
  const n = bytes.byteLength;
  const edge = n >= 4 ? (bytes[0] << 16) | (bytes[n >> 1] << 8) | bytes[n - 1] : n;
  return `${n}:${sha1FirstWord(bytes)}:${edge}`;
}

function putFontCache(key, map) {
  if (fontDecodeCache.has(key)) fontDecodeCache.delete(key);
  fontDecodeCache.set(key, map);
  if (fontDecodeCache.size > MAX_FONT_CACHE_ENTRIES) {
    const oldest = fontDecodeCache.keys().next().value;
    if (oldest !== undefined) fontDecodeCache.delete(oldest);
  }
}

export function buildFontDecodeMap(fontBytes, customTable = null) {
  const bytes = fontBytes instanceof Uint8Array ? fontBytes : new Uint8Array(fontBytes);
  const cacheKey = !customTable && bytes.byteLength >= 12 ? buildFontCacheKey(bytes) : "";
  if (cacheKey && fontDecodeCache.has(cacheKey)) {
    const cached = fontDecodeCache.get(cacheKey);
    putFontCache(cacheKey, cached);
    return new Map(cached);
  }

  const result = new Map();
  const table = customTable ?? getGlyphIndexTable();
  const sfnt = table.length ? readSfntTables(bytes) : null;
  if (!sfnt) return result;
  const { view, tables } = sfnt;
  const [head, maxp, loca, cmap, glyf] = ["head", "maxp", "loca", "cmap", "glyf"].map((t) => tables.get(t));
  if (!head || !maxp || !loca || !cmap || !glyf || head.offset + 52 > bytes.byteLength) return result;

  const offsets = readLocaOffsets(view, loca.offset, view.getUint16(maxp.offset + 4), view.getInt16(head.offset + 50));
  const codeToGlyph = offsets ? readCmap(view, cmap.offset) : null;
  if (!codeToGlyph?.size) return result;

  let hits = 0;
  for (const [cp, gid] of codeToGlyph) {
    if (gid + 1 >= offsets.length) continue;
    const start = offsets[gid], end = offsets[gid + 1];
    if (end <= start || glyf.offset + end > bytes.byteLength) continue;
    const decoded = findCodePointByHash(table, sha1FirstWord(bytes.subarray(glyf.offset + start, glyf.offset + end)));
    if (decoded === 0 || decoded === cp) continue;
    result.set(cp, String.fromCharCode(decoded));
    hits += 1;
  }
  const finalMap = hits >= MIN_MATCH_HITS ? result : new Map();
  if (cacheKey) putFontCache(cacheKey, finalMap);
  return new Map(finalMap);
}

function collectStyleSources(root) {
  const prioritized = [];
  const others = [];
  const pushCss = (css) => {
    if (!css?.includes("base64,")) return;
    (/font-cxsecret/i.test(css) ? prioritized : others).push(css);
  };
  for (const style of root?.querySelectorAll?.("style") ?? []) pushCss(style.textContent ?? "");
  try {
    for (const sheet of root?.styleSheets ?? []) {
      for (const rule of sheet.cssRules ?? []) pushCss(rule.cssText ?? "");
    }
  } catch {}
  return [...prioritized, ...others];
}

export function resolveDocumentSecretMap(root, customTable = null) {
  for (const css of collectStyleSources(root)) {
    FONT_DATA_URI_PATTERN.lastIndex = 0;
    let match;
    while ((match = FONT_DATA_URI_PATTERN.exec(css)) !== null) {
      const map = buildFontDecodeMap(decodeBase64Bytes(match[1]), customTable);
      if (map.size > 0) return map;
    }
  }
  return new Map();
}

export function decodeObfuscatedText(text, secretMap) {
  if (!text || !secretMap?.size) return text;
  let out = "", changed = false;
  for (const ch of text) {
    const mapped = secretMap.get(ch.codePointAt(0));
    if (mapped !== undefined) { out += mapped; changed = true; }
    else out += ch;
  }
  return changed ? out : text;
}

function decodeSubtreeTextNodes(node, secretMap) {
  if (node.nodeType === TEXT_NODE_TYPE) {
    const decoded = decodeObfuscatedText(node.nodeValue ?? "", secretMap);
    if (decoded !== node.nodeValue) node.nodeValue = decoded;
    return;
  }
  for (const child of node.childNodes ?? []) decodeSubtreeTextNodes(child, secretMap);
}

export function cloneCardWithDecodedSecrets(card, secretMap) {
  if (!card || !secretMap?.size) return card;
  const inheritedSecret = Boolean(card.closest?.(SECRET_NODE_SELECTOR));
  const hasSecretChild = !inheritedSecret && Boolean(card.querySelector?.(SECRET_NODE_SELECTOR));
  if (!inheritedSecret && !hasSecretChild) return card;

  const cloned = card.cloneNode(true);
  if (inheritedSecret) {
    decodeSubtreeTextNodes(cloned, secretMap);
  } else {
    const targets = [...cloned.querySelectorAll(SECRET_NODE_SELECTOR)];
    const roots = targets.filter((el) => !targets.some((other) => other !== el && other.contains(el)));
    for (const el of roots) decodeSubtreeTextNodes(el, secretMap);
  }
  return cloned;
}
