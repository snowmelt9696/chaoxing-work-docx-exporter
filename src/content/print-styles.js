export const PRINT_STYLES = `
@page { size: A4; margin: 18mm 18mm 20mm; }
* { box-sizing: border-box; }
body {
  margin: 0;
  color: #1f2937;
  font-family: "Times New Roman", "SimSun", "Songti SC", serif;
  font-size: 12pt;
  line-height: 1.65;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
h1.chapter {
  margin: 18pt 0 10pt;
  padding-bottom: 4pt;
  border-bottom: 1.5pt solid #1e3a5f;
  color: #1e3a5f;
  font-family: "Calibri", "Microsoft YaHei", "PingFang SC", sans-serif;
  font-size: 15pt;
  page-break-after: avoid;
}
h1.chapter:first-child { margin-top: 0; }
h2.section {
  margin: 14pt 0 8pt;
  padding-bottom: 3pt;
  border-bottom: 0.75pt solid #cbd5e1;
  color: #1e3a5f;
  font-family: "Calibri", "Microsoft YaHei", "PingFang SC", sans-serif;
  font-size: 13pt;
  page-break-after: avoid;
}
.shared {
  margin: 8pt 0;
  padding: 6pt 10pt;
  border-left: 2.5pt solid #64748b;
  background: #f8fafc;
  font-size: 11.5pt;
  break-inside: avoid;
  page-break-inside: avoid;
}
.shared b { color: #1e3a5f; font-family: "Calibri", "Microsoft YaHei", sans-serif; }
.q-block { margin-bottom: 11pt; }
.q-title { padding-left: 22pt; text-indent: -22pt; margin: 0 0 4pt; }
.q-num, .opt-label { color: #1e3a5f; font-weight: 700; }
.opt { padding-left: 38pt; text-indent: -18pt; margin: 2pt 0; color: #27272a; font-size: 11.5pt; }
.ans {
  margin: 5pt 0 0 22pt;
  padding: 4pt 8pt;
  border-left: 2.5pt solid #1d6f42;
  background: #f4f8f6;
  font-size: 11pt;
}
.ans.fb { border-left-color: #2563eb; background: #eff6ff; }
.ans-tag { font-weight: 700; color: #166534; }
.ans.fb .ans-tag { color: #1d4ed8; }
.q-img { display: block; max-width: 90%; max-height: 220pt; width: auto; height: auto; object-fit: contain; margin: 5pt 0 5pt 22pt; border-radius: 3pt; }
.q-table { width: calc(100% - 22pt); margin: 5pt 0 6pt 22pt; border-collapse: collapse; font-size: 10.5pt; break-inside: avoid; }
.q-table th, .q-table td { border: 0.6pt solid #cbd5e1; padding: 3.5pt 6pt; text-align: left; vertical-align: top; }
.q-table th { background: #f1f5f9; color: #1e3a5f; font-weight: 700; }
body.compact .q-table { width: calc(100% - 18pt); margin-left: 18pt; font-size: 8.5pt; }
.end-section { page-break-before: always; }
.ans-grid { width: 100%; border-collapse: collapse; margin: 6pt 0 10pt; table-layout: fixed; }
.ans-grid td { padding: 4pt 5pt; border-bottom: 0.5pt solid #e5e7eb; font-size: 11pt; }
.ans-grid .k { color: #1e3a5f; font-weight: 700; }
.ans-grid .v { color: #166534; font-weight: 700; }
.hl { color: #b91c1c; font-weight: 700; text-decoration: underline; text-underline-offset: 2pt; }
body.compact { font-size: 9.5pt; line-height: 1.42; }
body.compact .exam-body { column-count: 2; column-gap: 14pt; column-rule: 0.5pt solid #e2e8f0; }
body.compact h1.chapter { column-span: all; font-size: 13pt; margin: 10pt 0 7pt; }
body.compact .q-block { break-inside: avoid; margin-bottom: 6pt; }
body.compact .q-title { padding-left: 18pt; text-indent: -18pt; margin-bottom: 2pt; }
body.compact .opt { padding-left: 28pt; text-indent: -14pt; margin: 1pt 0; font-size: 9pt; }
body.compact .ans { margin: 3pt 0 0 18pt; padding: 2.5pt 6pt; font-size: 8.8pt; }
body.compact .q-img { max-width: 96%; max-height: 140pt; margin: 3pt 0 3pt 18pt; }
.opts-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1pt 8pt; padding-left: 18pt; }
.opts-grid-2 .opt { padding-left: 14pt; text-indent: -14pt; margin: 0; }
.clz-in { color: #b91c1c; font-weight: 700; text-decoration: underline; text-underline-offset: 2pt; padding: 0 2pt; }
.clz-blank { color: #64748b; padding: 0 2pt; }
.clz-neg { display: inline-block; margin-right: 4pt; padding: 0 4pt; border-radius: 3pt; background: #fef2f2; color: #b91c1c; font-size: 9pt; font-weight: 700; }
.clz-note { margin: 2pt 0 0 22pt; color: #64748b; font-size: 9.5pt; font-style: italic; }
`;
