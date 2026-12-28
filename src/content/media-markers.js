const MEDIA_IFRAME_PATTERN = /insert(voice|audio|video|doc|attach)|music|audio|video/i;

function pickMediaLabel(node, fallbackTag) {
  const rawName =
    node.getAttribute?.("title") ||
    node.getAttribute?.("data-name") ||
    node.getAttribute?.("name") ||
    node.querySelector?.(".ans-attach-title, .fileName, .name")?.textContent ||
    "";
  const name = rawName.replace(/\s+/g, " ").trim();
  return name ? `[${fallbackTag}：${name.slice(0, 48)}]` : `[${fallbackTag}]`;
}

export function annotateMediaElements(cloned, doc) {
  cloned.querySelectorAll("audio, .ans-audio, [data-module='insertvoice']").forEach((el) => {
    el.replaceWith(doc.createTextNode(` ${pickMediaLabel(el, "音频")} `));
  });
  cloned.querySelectorAll("video, .ans-video, [data-module='insertvideo']").forEach((el) => {
    el.replaceWith(doc.createTextNode(` ${pickMediaLabel(el, "视频")} `));
  });
  cloned.querySelectorAll(".ans-attach-ct, .attach-file, a[href*='/ananas/status/']").forEach((el) => {
    if (el.querySelector("img")) return;
    el.replaceWith(doc.createTextNode(` ${pickMediaLabel(el, "附件")} `));
  });
  cloned.querySelectorAll("iframe[src], iframe[data]").forEach((frame) => {
    const src = frame.getAttribute("src") || "";
    const data = frame.getAttribute("data") || "";
    if (!MEDIA_IFRAME_PATTERN.test(src) && !/"(?:objectid|name)"/i.test(data)) return;
    let label = "附件";
    if (/voice|audio|music/i.test(src)) label = "音频";
    else if (/video/i.test(src)) label = "视频";
    const nameMatch = data.match(/"name"\s*:\s*"([^"]{1,60})"/);
    const name = nameMatch ? nameMatch[1].trim() : "";
    frame.replaceWith(doc.createTextNode(` ${name ? `[${label}：${name}]` : `[${label}]`} `));
  });
}
