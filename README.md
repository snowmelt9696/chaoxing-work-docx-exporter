# 学习通作业 DOCX 导出

> 作者：snowmelt

支持 **电脑端浏览器扩展（Manifest V3）** 与 **手机端/桌面端油猴脚本（UserScript）**，一键把学习通单页作业/考试或整门课程作业/考试列表导出为现代考卷印刷风 DOCX 或 ZIP 文档。

## 核心能力

- **精准适配学习通页面**：支持新版作业查看页、新版考试查看详情页、共用题干病例题（A3/A4 型），兼容旧版 DOM、`iframe` 嵌套页及高校自定义域名；扩展采用点击按需注入，免刷新使用。
- **全题型与医学排版真保真**：支持单选题、多选题、判断题、**多空填空题**与主观题；自动保留化学/医学符号真实上下标（`Ca²⁺`、`β₁`、`H₂O`、`PaO₂`）、拉丁学名斜体（*Staphylococcus aureus*）与题干下划线；题后选择题自动按选项反查输出“字母：选项内容”。
- **三态答案与单页错题本**：支持“紧跟题后 / 附在文末（5 列等宽表格）/ 不含答案”三选一；支持未公布标准答案时可选“采用已答对的我的答案”，以及单页/批量「仅导出错题」。
- **多格式导出 & 医学刷题闭环**：除现代考卷印刷风 **DOCX / ZIP** 外，单页与批量均支持一键导出 **Markdown（`.md`，适配 Notion / Obsidian / AI 对话）**、**Anki 记忆卡（`.txt`，原生保留上下标/斜体/下划线与自动标签）**，单页还支持**一键复制纯文本**。
- **智能跨作业去重（抗乱序 + 补全答案）**：批量去重同时校验共用题干与排序后选项，可识别学习通随机乱序选项的重复题，并在合并重复题时自动保留更完整的标准答案与错题标记。
- **课程作业/考试一键批量导出**：在课程“作业”或“考试”列表页自动翻页扫描全部已完成项目，支持**合集 DOCX（带 Word 导航大纲）/ 独立 ZIP / Markdown / Anki 卡片**，支持**关键词搜索、反选、正序反转、错题本、缓存汇总与登录失效自动提示**。
- **真实图片内嵌**：自动抓取题干、共用材料与选项内图片按 A4 版心等比缩放嵌入 Word，失败时优雅降级为 `[图片]` 占位。
- **手机端油猴脚本（支持可拖动悬浮球 & 动态页面监测）**：构建同步输出独立油猴脚本 `dist/chaoxing-docx-exporter.user.js`，可在手机端 Edge（Tampermonkey）/ Safari（Stay、Userscripts）直接悬浮球呼出（支持上下拖动记忆位置、油猴菜单呼出与 SPA 切页自动刷新），全套单页与批量功能均可用。

## 安装与使用

### 方式一：电脑端 Edge / Chrome 浏览器扩展

1. 安装 Node.js 20+（推荐 Node.js 24），执行 `npm install` 与 `npm run build`（如需打包分发压缩包可执行 `npm run package`）。
2. 在 Edge 打开 `edge://extensions`（或 Chrome 打开 `chrome://extensions`），开启“开发人员模式”。
3. 点击“加载解压缩的扩展”，选择本项目的 `dist` 目录。
4. 登录学习通打开作业/考试查看页或课程作业/考试列表页，点击扩展图标即可导出。

### 方式二：手机端 Edge / Safari（油猴脚本，一键安装）

1. 在手机端 Edge 安装 **Tampermonkey（油猴）** 扩展（iOS Safari 可使用 **Stay** 或 **Userscripts**）。
2. 直接点击下方链接即可触发油猴一键安装（并支持自动更新）：
   - 👉 [点击一键安装 chaoxing-docx-exporter.user.js](https://github.com/snowmelt9696/chaoxing-work-docx-exporter/releases/latest/download/chaoxing-docx-exporter.user.js)
   - （也可本地执行 `npm run build` 后手动导入 `dist/chaoxing-docx-exporter.user.js`）
3. 在手机浏览器打开学习通作业/考试查看页或作业/考试列表页，点击右下角蓝色悬浮按钮 **“↓ 导出题库 / ↓ 批量导出”**（可上下拖动调整位置，也可从油猴菜单直接呼出）即可导出。

## 开发命令

```powershell
npm install
npm run build
npm run package
npm test
```
