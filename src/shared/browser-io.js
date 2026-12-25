const REVOKE_URL_DELAY_MS = 60_000;

export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_URL_DELAY_MS);
}

export function triggerTextDownload(text, filename, mimeType = "text/plain;charset=utf-8") {
  const content = mimeType.includes("text/plain") ? `\uFEFF${text}` : text;
  const blob = new Blob([content], { type: mimeType });
  triggerBlobDownload(blob, filename);
}

export async function copyPlainText(text) {
  if (!navigator.clipboard?.writeText) {
    throw new Error("当前浏览器不支持剪贴板写入");
  }
  await navigator.clipboard.writeText(text);
}
