export function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderRunsToHtml(text, runs) {
  if (!runs?.length) return escapeHtml(text).replace(/\n/g, "<br>");
  return runs
    .map((seg) => {
      let chunk = escapeHtml(seg.text).replace(/\n/g, "<br>");
      if (seg.superScript) chunk = `<sup>${chunk}</sup>`;
      if (seg.subScript) chunk = `<sub>${chunk}</sub>`;
      if (seg.italics) chunk = `<i>${chunk}</i>`;
      if (seg.underline) chunk = `<u>${chunk}</u>`;
      if (seg.accentBold) chunk = `<span class="opt-label">${chunk}</span>`;
      if (seg.highlight) chunk = `<span class="hl">${chunk}</span>`;
      return chunk;
    })
    .join("");
}
