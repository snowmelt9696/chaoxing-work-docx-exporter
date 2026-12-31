# 项目级工程规则与经验沉淀（AGENTS.md）

本文件记录「学习通题库提取」项目的硬性约束与反复验证过的避坑经验，所有后续修改必须遵守。

## 核心工程约束

- **模块分层（严格有向无环图，由 `test/architecture-shared.test.js` 强校验）**：
  - `src/content/`、`src/shared/` 严禁反向依赖 `src/batch/`、`src/popup/`、`src/userscript/`。
  - `src/batch/` 严禁依赖 `src/popup/`、`src/userscript/`。
  - 全部 `src/**/*.js` 与 `test/**/*.js` 单文件 **≤ 300 行**，禁止循环依赖。
- **内容与文档规范**：
  - 作者统一标注 `snowmelt`；不提取学习通「答案解析」；答案文案不出现「我的答对作答」。
  - DOCX XML 严禁输出 `<w:keepLines/>` 与 `<w:keepNext/>`（防止 Word 段落前出现黑点）。
  - 保持零界面冗余：高频项精简展示，低频项收纳进「更多排版与筛选」折叠区，不随意堆叠复选框。

---

## 经验沉淀

### 1. 弹窗/列表重绘严禁重置滚动位置，底部操作区必须常驻吸底

- **标题**：禁止破坏性重绘导致滚动条弹回顶部 & 弹窗底部操作区吸底
- **触发信号**：编写或修改任何基于 `innerHTML` / `replaceChildren` 全量重绘的弹窗、抽屉、长列表（如油猴单页/批量弹窗、桌面批量列表、离线刷题答题卡）时。
- **根因 / 约束**：使用 `innerHTML = ...` 或 `replaceChildren(...)` 销毁并重建含滚动条的容器时，浏览器会将新 DOM 节点的 `scrollTop` 归零，导致用户勾选某一行、点击二次确认或切换开关后被迫弹回顶部、反复往下滑。
- **正确做法**：
  1. **布局先行**：任何带长列表或网格的弹窗/抽屉，必须采用三段式 Flex 布局（`header` 固定顶栏 + 中间列表独立 `overflow-y: auto` 滚动 + `footer` 操作栏常驻吸底），不要把「清空 / 确认 / 导出」等操作按钮塞在长滚动内容最末尾。
  2. **重绘保位**：凡调用 `innerHTML` 或 `replaceChildren` 重绘容器，必须在重绘前读取外层与内层所有滚动容器的 `scrollTop`，并在重绘后立刻写回（仅在用户主动变更搜索关键词等明确重置场景下才归零）。
  3. **最小更新优先**：能局部改节点状态/文案的，不整块重建父容器。
- **验证方式**：在 JSDOM 单元测试中显式设置容器 `scrollTop > 0` 后触发交互重绘，断言重绘前后 `scrollTop` 保持不变。
- **适用范围**：`src/userscript/`、`src/batch/`、`src/popup/`、`src/content/quiz-html-*.js` 及未来所有前端交互视图。

### 2. 同源子 iframe 异步加载内容必须监听子文档 DOM 变动

- **标题**：油猴顶层生命周期必须监听同源子 iframe 内部异步渲染
- **触发信号**：学习通新栏目（如「错题集」`#frame_content-ctj`）在 iframe `load` 事件后仍通过 AJAX 异步渲染题目。
- **根因 / 约束**：仅监听顶层 `document.body` 的 `MutationObserver` 感知不到子 iframe 内部 AJAX 插入节点，会导致悬浮球漏显示。
- **正确做法**：统一通过 `createFrameWatcher`（[frame-detect.js](src/userscript/frame-detect.js)）同时监听子 iframe 的 `load`、`style/hidden/src` 属性变化及 `contentDocument.body` 的 `MutationObserver`，并在 `pagehide` 统一释放。
- **验证方式**：单元测试模拟子 iframe 延迟写入题目 DOM，断言回调触发且识别成功。
- **适用范围**：`src/userscript/frame-detect.js`、`src/userscript/index.js`。
