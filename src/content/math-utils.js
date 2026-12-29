const SUP_MAP = {
  "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
  "+": "⁺", "-": "⁻", "=": "⁼", "(": "⁽", ")": "⁾", n: "ⁿ", i: "ⁱ"
};
const SUB_MAP = {
  "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉",
  "+": "₊", "-": "₋", "=": "₌", "(": "₍", ")": "₎", "/": "/",
  a: "ₐ", e: "ₑ", o: "ₒ", x: "ₓ", h: "ₕ", k: "ₖ", l: "ₗ", m: "ₘ", n: "ₙ", p: "ₚ", s: "ₛ", t: "ₜ"
};
const SYMBOL_MAP = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε", zeta: "ζ",
  eta: "η", theta: "θ", iota: "ι", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ",
  pi: "π", rho: "ρ", sigma: "σ", tau: "τ", upsilon: "υ", phi: "φ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
  Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Pi: "Π", Sigma: "Σ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
  times: "×", div: "÷", pm: "±", mp: "∓", cdot: "·", ast: "*", star: "★",
  leq: "≤", le: "≤", geq: "≥", ge: "≥", neq: "≠", ne: "≠", approx: "≈", equiv: "≡", sim: "~", propto: "∝",
  infty: "∞", partial: "∂", nabla: "∇", sum: "∑", prod: "∏", int: "∫",
  in: "∈", notin: "∉", subset: "⊂", subseteq: "⊆", cup: "∪", cap: "∩",
  rightarrow: "→", to: "→", leftarrow: "←", leftrightarrow: "↔", rightleftharpoons: "⇌", leftrightharpoons: "⇌",
  Rightarrow: "⇒", Leftarrow: "⇐", Leftrightarrow: "⇔", uparrow: "↑", downarrow: "↓",
  degree: "°", circ: "°", permil: "‰", micro: "μ", ldots: "…", cdots: "⋯",
  quad: " ", qquad: " ", ",": " ", ";": " ", ":": " ", "!": ""
};
const UNWRAP_COMMANDS = new Set(["text", "textrm", "textbf", "mathrm", "mathbf", "mathit", "mathsf", "operatorname", "ce", "boxed"]);
const IGNORE_COMMANDS = new Set(["left", "right", "limits", "nolimits", "displaystyle", "textstyle", "scriptstyle", "big", "Big", "bigg", "Bigg"]);
const INLINE_LATEX_PATTERN = /\$\$([\s\S]+?)\$\$|\\\(([\s\S]+?)\\\)|\\\[([\s\S]+?)\\\]/g;
const TEXT_NODE_TYPE = 3;

function readGroup(src, start) {
  let i = start;
  while (i < src.length && /\s/.test(src[i])) i += 1;
  if (i >= src.length) return { content: "", next: i };
  if (src[i] === "{") {
    let depth = 0;
    const begin = i + 1;
    for (; i < src.length; i += 1) {
      if (src[i] === "\\" && i + 1 < src.length) { i += 1; continue; }
      if (src[i] === "{") depth += 1;
      else if (src[i] === "}") {
        depth -= 1;
        if (depth === 0) return { content: src.slice(begin, i), next: i + 1 };
      }
    }
    return { content: src.slice(begin), next: src.length };
  }
  if (src[i] === "\\") {
    const m = src.slice(i).match(/^\\(?:[A-Za-z]+|.)/);
    const tok = m ? m[0] : src[i];
    return { content: tok, next: i + tok.length };
  }
  return { content: src[i], next: i + 1 };
}

function mapScriptChars(text, map) {
  let out = "";
  for (const ch of text) {
    if (ch === " ") continue;
    const mapped = map[ch];
    if (!mapped) return "";
    out += mapped;
  }
  return out;
}

function formatScript(rawExpr, isSuper) {
  const rendered = renderLatexExpr(rawExpr).trim();
  if (!rendered) return "";
  if (isSuper && rendered === "°") return "°";
  const mapped = mapScriptChars(rendered, isSuper ? SUP_MAP : SUB_MAP);
  if (mapped) return mapped;
  const op = isSuper ? "^" : "_";
  return rendered.length === 1 ? `${op}${rendered}` : `${op}(${rendered})`;
}

function wrapFracPart(part) {
  const trimmed = part.trim();
  if (!trimmed) return "";
  return /[+\-\s/]/.test(trimmed) && !(trimmed.startsWith("(") && trimmed.endsWith(")"))
    ? `(${trimmed})`
    : trimmed;
}

function renderLatexExpr(src) {
  let out = "";
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === "{") {
      const grp = readGroup(src, i);
      out += renderLatexExpr(grp.content);
      i = grp.next;
      continue;
    }
    if (ch === "}") { i += 1; continue; }
    if (ch === "^" || ch === "_") {
      const grp = readGroup(src, i + 1);
      out += formatScript(grp.content, ch === "^");
      i = grp.next;
      continue;
    }
    if (ch === "\\") {
      const cmdMatch = src.slice(i + 1).match(/^([A-Za-z]+|[^A-Za-z\s])/);
      if (!cmdMatch) { i += 1; continue; }
      const cmd = cmdMatch[1];
      i += 1 + cmd.length;
      if (cmd === "frac" || cmd === "dfrac" || cmd === "tfrac") {
        const num = readGroup(src, i);
        const den = readGroup(src, num.next);
        out += `${wrapFracPart(renderLatexExpr(num.content))}/${wrapFracPart(renderLatexExpr(den.content))}`;
        i = den.next;
        continue;
      }
      if (cmd === "sqrt") {
        let rootPrefix = "";
        let cur = i;
        while (cur < src.length && /\s/.test(src[cur])) cur += 1;
        if (src[cur] === "[") {
          const closeIdx = src.indexOf("]", cur + 1);
          if (closeIdx > cur) {
            const nExpr = renderLatexExpr(src.slice(cur + 1, closeIdx)).trim();
            rootPrefix = mapScriptChars(nExpr, SUP_MAP) || `${nExpr}`;
            cur = closeIdx + 1;
          }
        }
        const body = readGroup(src, cur);
        const inner = renderLatexExpr(body.content).trim();
        out += `${rootPrefix}√${inner.length > 2 && /[+\-\s/]/.test(inner) ? `(${inner})` : inner}`;
        i = body.next;
        continue;
      }
      if (UNWRAP_COMMANDS.has(cmd)) {
        const grp = readGroup(src, i);
        out += cmd === "text" || cmd === "textrm" ? grp.content : renderLatexExpr(grp.content);
        i = grp.next;
        continue;
      }
      if (IGNORE_COMMANDS.has(cmd)) continue;
      if (cmd === "\\" || cmd === "newline") { out += "\n"; continue; }
      if (Object.hasOwn(SYMBOL_MAP, cmd)) {
        const sym = SYMBOL_MAP[cmd];
        out += sym;
        if (/^[\u0391-\u03C9]$/.test(sym)) {
          while (i < src.length && src[i] === " ") i += 1;
        }
        continue;
      }
      if (/^[%$#&_^{}]$/.test(cmd)) { out += cmd; continue; }
      out += cmd;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

export function latexToReadableText(rawLatex) {
  const input = String(rawLatex ?? "").trim();
  if (!input) return "";
  return renderLatexExpr(input).replace(/[ \t]{2,}/g, " ").trim();
}

function replaceInlineLatexInTextNodes(root) {
  const stack = [root];
  while (stack.length) {
    const node = stack.pop();
    if (node.nodeType === TEXT_NODE_TYPE) {
      const val = node.nodeValue ?? "";
      if (val.includes("\\(") || val.includes("\\[") || val.includes("$$")) {
        INLINE_LATEX_PATTERN.lastIndex = 0;
        node.nodeValue = val.replace(INLINE_LATEX_PATTERN, (_, a, b, c) => latexToReadableText(a ?? b ?? c));
      }
      continue;
    }
    const children = node.childNodes ?? [];
    for (let idx = children.length - 1; idx >= 0; idx -= 1) stack.push(children[idx]);
  }
}

export function annotateMathElements(root, doc) {
  if (!root?.querySelectorAll || !doc) return;

  for (const katex of [...root.querySelectorAll(".katex-display, .katex")]) {
    if (!katex.isConnected && katex !== root && !root.contains(katex)) continue;
    const ann = katex.querySelector("annotation[encoding='application/x-tex'], annotation");
    const tex = ann?.textContent?.trim();
    if (tex) katex.replaceWith(doc.createTextNode(latexToReadableText(tex)));
  }

  for (const script of [...root.querySelectorAll("script[type^='math/tex']")]) {
    const tex = script.textContent?.trim();
    if (!tex) continue;
    const prev = script.previousElementSibling;
    if (prev?.matches?.(".MathJax, .MathJax_Display, .MathJax_SVG, .MathJax_CHTML")) prev.remove();
    const prevPreview = script.previousElementSibling;
    if (prevPreview?.matches?.(".MathJax_Preview")) prevPreview.remove();
    script.replaceWith(doc.createTextNode(latexToReadableText(tex)));
  }

  for (const el of [...root.querySelectorAll("mjx-container[data-tex], [data-latex]:not(img)")]) {
    const tex = (el.getAttribute("data-tex") || el.getAttribute("data-latex") || "").trim();
    if (tex) el.replaceWith(doc.createTextNode(latexToReadableText(tex)));
  }

  replaceInlineLatexInTextNodes(root);
}
