# 更新日志（Changelog）

## v1.8.0

### 离线刷题 HTML 沉浸体验全面进化
- **题目收藏本（⭐ 收藏/难题标记）**：每道题右上角可一键收藏，顶栏新增「⭐ 收藏(N)」快速筛选，答题卡同步金框高亮；从完卷卡片点击「清零重刷」时自动保留收藏标记，便于考前二刷重点难题。
- **自动续刷上次题号 + 顶部实时进度条**：自动记忆上次刷到的题目位置，关闭浏览器重开即无缝接续；顶栏底部新增 3px 渐变进度条直观呈现整体刷题进度。
- **答对自动下一题 + 移动端左右滑动切题 + 病例题原子乱序**：
  - 答题卡内置 **「⚡ 答对自动下题」** 开关（答对后 0.65s 平滑自动跳下一题，答错则停留方便看正确答案）。
  - 手机/平板端支持在题目卡片上**左滑下一题、右滑上一题**。
  - 随机打乱升级为**原子块乱序**，含 `【共用材料】` 的病例串题/阅读理解小题始终成组相连不拆散。
- **内核模块化拆分**：将刷题运行时拆分为 [quiz-html-state.js](src/content/quiz-html-state.js) 与 [quiz-html-runtime.js](src/content/quiz-html-runtime.js)，结构更清晰易维护。

## v1.7.1

### 离线刷题 HTML 体验增强
- **完卷自动结算卡片**：本轮全部答完后自动展示正确率、答对/错题统计，并提供 **「📌 只刷本次错题」**（自动重置错题作答状态，直接重新点选重练，答对自动移出错题本）与 **「🔁 清零重刷」** 快捷入口。
- **防误触二次确认清零 & 单题「重做本题」**：答题卡内点击「🗑️ 清空进度」需再次点击确认，避免刷了一百多题手滑全清；每道已答题答案栏新增「重做本题」按钮，点错可单题立刻重答。

## v1.7.0

### 新增「离线刷题 HTML（双击即刷）」导出模式
- **单文件离线刷题本全端上线**：新增 [quiz-html-export.js](src/content/quiz-html-export.js)、[quiz-html-runtime.js](src/content/quiz-html-runtime.js) 与 [quiz-html-styles.js](src/content/quiz-html-styles.js)，零新增勾选开关，在单页（Popup / 油猴弹窗）与批量面板（桌面批量页 / 油猴批量弹窗）均提供 **「离线刷题」** 导出项，导出单一 `.html` 文件，断网双击即可在浏览器直接开刷。
- **完整刷题交互与数据保真**：
  - 支持单选题一触判分、多选题多选提交、判断题自动生成对/错按钮、填空/简答题查看答案并自标掌握/错题。
  - 原生保留 `【共用材料】` / `【共用备选答案】`、HTML 表格、Base64 内嵌配图、Unicode 医学公式与题眼标红。
  - 内置 **刷题/背题一键切换**、**自动错题本**、**章节/题型筛选**、**关键词搜题**、**答题卡跳题与随机打乱**、**本地进度自动记忆**、**深浅色切换**与**电脑端键盘快捷键（`1-6`/`A-F` 选题、`←`/`→` 切题、`Enter` 确认）**。

## v1.6.0

### 质量自检、医学挖空与移动端精修
- **全端导出质量自检摘要 + 按筛选按需抓图**：
  - 新增 [quality-audit.js](src/content/quality-audit.js) 并接入单页（[single-export-runner.js](src/shared/single-export-runner.js)、[popup.js](src/popup/popup.js)、[single-actions.js](src/userscript/single-actions.js)）与批量导出（[batch-export-runner.js](src/batch/batch-export-runner.js)），导出完成后在状态栏直观提示「含图数、原生表格数、缺答案题数、失败占位图数、加密字抽查提醒」，零新增弹窗打扰。
  - 单页导出（含仅导错题/题型筛选）改为仅抓取当前筛选命中题目所需的图片，不再白白下载已被过滤题目的配图。
- **医学挖空排除展开 & 临床题眼词库升级**：
  - [cloze-format.js](src/content/cloze-format.js) 新增自动展开 `除A外均正确` / `除A、B外均对` 及 `A或B均可` / `A, B` 类医学复合选项，并在 Anki Cloze 卡片中转义答案内的 `::` 防止被误解析为填空提示分隔符。
  - [highlight-utils.js](src/content/highlight-utils.js) 扩充 `金标准`、`首选治疗`、`首选检查`、`一线药物`、`绝对禁忌`、`相对禁忌`、`最具特异性`、`最有价值`、`特征性`、`不可逆` 等高频临床考眼词。
- **移动端安全区、触控反馈与深色可访问性打磨**：[ui-styles.js](src/userscript/ui-styles.js) 支持 `86dvh` 动态视口高度与 `env(safe-area-inset-bottom)` iOS 底部安全区留白，消除点击灰块、增加按压微反馈与 `:focus-visible` 键盘焦点环。

## v1.5.0

### 抓取鲁棒性与导出精度升级
- **批量抓取自适应限流退避 & 登录/频控熔断保护**：[batch-fetcher.js](src/batch/batch-fetcher.js) 遇 `429`/5xx/超时自动动态加倍请求间隔并在恢复后平滑回落；一旦检测到登录过期或安全验证/频控立即熔断队列、停止无效刷请求，配合断点续传缓存实现零浪费重连恢复。
- **章节多标签局部容错**：[chapter-fetcher.js](src/batch/chapter-fetcher.js) 改用 `Promise.allSettled` 探测章节卡片与多测验，单个视频/异常标签 404 不再连坐丢弃同章其它有效测验。
- **复合病例题原子分组保护 & 客观题清单补全**：[question-filter.js](src/content/question-filter.js) 在按题型分组时保护含混合子题型（如单选+简答）的共用材料大题整体归入「复合题」，避免长材料被拆散到多个大节重复输出；客观题筛选新增覆盖 `A3/A4型题`、`选词填空`、`连线题`、`配对题`、`匹配题`、`排序题`。
- **Anki 记忆卡原生 HTML 表格 & 答案排版精度修复**：[alt-export.js](src/content/alt-export.js) 在普通与挖空 Anki 卡片中同步渲染 `<table class="q-table">` 原生表格且不重复平铺文本；[docx-answers.js](src/content/docx-answers.js) 让「仅选项字母」同步支持错题集编号共用选项答案（如 `(1) A；(2) C；(3) D`），并修复文末长多选答案误带入冗长富文本正文的问题。

## v1.4.0

### 内核三大专项深度升级
- **WebP 离线无 Canvas 尺寸解析 + 大文档内存与流式 ZIP 优化**：
  - 新增纯二进制解析模块 [image-dimensions.js](src/content/image-dimensions.js)，离线支持 WebP（VP8X / VP8L / VP8）及 PNG / JPEG / GIF / BMP 尺寸读取，同步精简 [image-loader.js](src/content/image-loader.js)。
  - [batch-docx.js](src/batch/batch-docx.js) 打包独立 ZIP 时对已压缩 `.docx` 采用 `STORE` 零二次压缩并分段让出主线程，大幅加快 50+ 份课程打包速度、降低内存峰值；[batch-export-runner.js](src/batch/batch-export-runner.js) 淘汰图片缓存时主动释放 `_dataUrl` 字符串内存。
- **批量抓取断点续传持久化缓存（刷新页面自动接力）**：
  - 新增 [batch-checkpoint.js](src/shared/batch-checkpoint.js)，将已抓取完成的作业/考试/章节测验自动持久化至本地存储（2 小时 TTL、80 份上限、存储满自动淘汰最旧项防崩溃）。
  - 已接入桌面批量页 [batch.js](src/batch/batch.js)、油猴批量弹窗 [batch-modal.js](src/userscript/batch-modal.js) 与 [batch-controller.js](src/batch/batch-controller.js)：长课程中途遇登录过期或验证刷新页面后，重新打开批量面板自动恢复已抓成果并标注「已缓存」，零重复抓网、零额外界面开关。
- **LaTeX / KaTeX / MathJax 医学公式高可读 Unicode 渲染引擎**：
  - 新增零依赖解析器 [math-utils.js](src/content/math-utils.js) 并接入 [text-utils.js](src/content/text-utils.js)，在提取阶段自动将 `.katex`、MathJax `<script type="math/tex">`、`[data-latex]` 及行内 `\(...\)` / `$$...$$` 转为高可读 Unicode（如 `t₁/₂ = 0.693/k`、`Ca²⁺ + HCO₃⁻ ⇌ CaCO₃`、`α受体`、`ΔG ≤ 0`、`37°C`），告别公式错位乱序与重复输出，同时完整保留普通 `$100` 金额文本。

## v1.3.0

### 内核性能与稳定性深度优化
- **加密字体解码器 LRU 缓存提速**：[cxsecret-decoder.js](src/content/cxsecret-decoder.js) 新增 16 槽位 TTF 字形映射 LRU 缓存，80+ 节长课程批量抓取复用相同加密字体时直接命中缓存，避免重复解析字形与 SHA-1 哈希计算。
- **内联 Base64 图片零网络解码 + 弱网自动重试 + 大图库防淘汰**：
  - [image-loader.js](src/content/image-loader.js) 直接在内存解析 `data:image/*;base64,...` 内联公式/结构式图片，彻底绕开油猴 `GM_xmlhttpRequest` 对 `data:` URI 的拦截报错；外链图片新增弱网瞬时失败自动重试 1 次。
  - [batch-export-runner.js](src/batch/batch-export-runner.js) 将单次导出图片集与跨次 LRU 缓存（扩容至 300 槽位）解耦，修复超 200 张图片的医学课程合集导出时前序章节图片被缓存淘汰变成 `[图片]` 占位符的隐患。
- **批量去重指纹与错题状态加固**：[batch-transform.js](src/batch/batch-transform.js) 将选项图片与共用材料图片纳入去重指纹并剥离学习通易变查询参数，防止纯图选项（心电图/病理切片）被误去重；合并重复题元数据时保持错题/答对状态互斥一致并优先保留含表格的完整版本。
- **原生表格 `colspan` 合并单元格 & 挖空模式（Cloze）全链路表格保真**：
  - [media-table-utils.js](src/content/media-table-utils.js) 与 [docx-table.js](src/content/docx-table.js) 仅抓取直接行（隔离嵌套子表噪音）并原生支持 `colspan` 合并表头/单元格。
  - [cloze-transform.js](src/content/cloze-transform.js)、[cloze-docx.js](src/content/cloze-docx.js)、[print-export.js](src/content/print-export.js) 与 [alt-export.js](src/content/alt-export.js) 在挖空速背模式下同步保留原生表格且不重复输出纯文本，错题集「共用选项题」在挖空模式下自动保留备选答案不丢失。

## v1.2.1

### 问题修复
- **修复学习通「错题集」异步加载后悬浮球不出现的问题**：学习通错题集在 `#frame_content-ctj` 加载完成后才通过 AJAX 异步渲染题目，此前油猴脚本仅监听顶层文档变动，导致切换至「错题集」时悬浮球消失且无法触发导出；现通过 [frame-detect.js](src/userscript/frame-detect.js) 新增 `createFrameWatcher`，自动监听同源子 iframe 内部 DOM 变化与显示状态切换，AJAX 渲染完成瞬间立即弹出「↓ 导出错题集」。
- **过滤隐藏的历史栏目 iframe & 增强错题集分页容错**：切换课程左侧栏目时自动跳过 `display: none` 隐藏 iframe，避免旧栏目干扰当前页识别；桌面扩展 Popup 拉取错题集额外分页出错时优雅降级保留已加载题目，确保随时可导出。

## v1.2.0

### 富媒体与原生表格全链路保真
- **题干与共用材料 HTML 表格原生渲染**：完整解析血气分析、检验单、药动学参数等题干与共用材料中的 `<table>`，在 **DOCX** 中渲染为带表头浅底色与防拆行边框的原生 Word 表格，在 **打印/PDF** 中渲染为考卷风 `<table class="q-table">`，在 **Markdown** 中输出标准 GFM 表格，且自动去重表格纯文本、不重复出现。
- **按宽高比自适应配图缩放**：升级图片布局算法（[docx-compact.js](src/content/docx-compact.js)）与 JPEG 全 SOF 尺寸解析（[image-loader.js](src/content/image-loader.js)），区分题干图、选项图与双栏紧凑模式的最大宽高边界，避免窄高流程图/心电图撑破版面或失真。
- **音视频与附件占位保留**：新增 [media-markers.js](src/content/media-markers.js)，将题干中的 `<audio>`、`<video>`、`.ans-attach-ct` 与媒体 iframe 自动保留为 `[音频：...]` / `[视频：...]` / `[附件：...]` 文本标记，听力/视频题不再静默丢失。

### 复合题型与官方「错题集」零配置直出
- **官方「错题集」页面自动识别与全分页拉取**：新增 [wrong-book-extractor.js](src/content/wrong-book-extractor.js) 与 [wrong-book-fetcher.js](src/batch/wrong-book-fetcher.js)，在课程左侧进入「错题集」（`pageHeader=4` / `#frame_content-ctj`）即可直接识别导出（油猴悬浮球显示「↓ 导出错题集」，自动拼接课程名为 `课程名-错题集`）；支持单选/多选/判断/填空/简答、错题集内 `[共用选项题]`（保留 `(1) C；(2) C；(3) C` 不去重）与 `[阅读理解]` 嵌套小题拆解，自动过滤删除按钮/图标、隐藏辅助文本与答案解析；多页错题集自动通过 `/mooc2-ans/wrongque/data` 补全全部未滚动分页并按 `recordid` 去重，零额外界面开关。
- **复合大题统一拆解补强**：扩展识别 `.reading_answer`、`.sub_item`、`.cloze_item`、`.material_sub` 及 `(1)` 编号前缀子题，统一转为顶部 `【共用材料】` + 独立子题结构，并新增 `连线题` / `匹配题` / `A3/A4型题` / `阅读理解题` / `材料分析题` / `病例分析题` 题型支持。

## v1.1.0

### 内部结构优化
- **消除多端重复逻辑，统一共享工具层**：将题型分组（`groupQuestionsByType`）、批量过滤参数组装（`buildBatchFilterOptions`）、折叠抽屉已开启项计数（`countActiveBatchMore` / `countActiveSingleMore`）与通用占位标题判断（`isGenericWorkTitle`）统一沉淀至 [question-filter.js](src/content/question-filter.js) 与 [export-config.js](src/shared/export-config.js)，同步抽取 [popup-view.js](src/popup/popup-view.js) 的控件同步函数，大幅精简 `popup.js`、`docx-export.js`、`print-export.js`、`batch-ui.js` 与 `modal-render.js`。

### 功能补强
- **修复多行选项截断 & 增强未提交/作答中试卷兼容**：修复选项正则在换行处截断的问题，完整提取含 `<p>` / `<br>` 的多行选项与作答页 `.stem_answer .answerBg` 选项。
- **补强 A3/A4 病例串题与阅读理解子题容器识别**：支持 `.sub_ques` / `.subQuestion` / `.reading_item` 等非 `.questionLi` 嵌套子题拆分并保留共用题干材料。
- **补强多选分号分隔、判断题多符号与公式防重**：支持 `A;B;C` / `A；C` 多选格式与 `✔`/`✓`/`✘`/`✗`/`是`/`否`/`Y`/`N` 判断答案；自动隐藏 KaTeX / MathJax 辅助 MathML 节点，避免数学/药动学公式重复输出两遍。

### 体验优化
- **桌面批量页整行点击勾选 & 悬停高亮**：整行改为 `<label>`，点标题即可直接切换勾选。
- **纯视频章节友好提示 & 扫描进度反馈**：全部选中纯视频无测验章节时明确提示「均为纯视频/无测验」，不再误报登录异常；油猴批量弹窗首屏多页扫描同步显示平滑进度条；悬浮球新增防连点并发锁与双击位置复位。

## v1.0.0

### 里程碑总览 & 本次核心升级
- **考试成绩概览页（`/exam-ans/exam/test/look`）一键直出**：点进考试成绩概览页即可直接呼出「导出试卷」，插件自动跟随「查看试卷详情」中转链接提取真实试卷正文，电脑扩展与油猴脚本均免去二次跳转。
- **富文本与去重深度补强**：
  - 自动分隔题干内 HTML 表格单元格（`pH | PaCO₂ | Ca²⁺`），不再黏连血气/检验数值；支持 UEditor 内联样式 `vertical-align: super/sub` 上下标保真。
  - B1 / 共用选项题支持跨试卷乱序选项智能去重，并在合并去重时自动保留完整标准答案。
- **文档与打印 PDF 排版对齐 + 并发提速**：
  - 打印/存 PDF 现已与 DOCX 保持完全一致的题型分组标题（`一、单选题`、`二、多选题`、`三、B1型题`）与顺序重排，且 `【共用材料】` / `【共用备选答案】` 卡片在 PDF 分页时不撕裂。
  - 合集 DOCX 首页新增简洁课程合集标题栏（含份数与总题数），`【共用备选答案】` 内 `A. / B. / C.` 选项标号加粗高亮。
  - 章节测验多卡片标签改为并发探测，大幅提升 80+ 节长课程的扫描速度。
- **实时筛选题数预览 & 键盘交互完善**：单页导出按钮与已缓存批量导出按钮实时展示筛选/去重后的精准可导出题数（无题时自动禁用防误点）；油猴弹窗新增 `Esc` 快捷键关闭并彻底清理事件监听、防止连点叠加。

## v0.10.9

### 界面与体验优化
- **重构导出选项排版（精简标签 + 双列胶囊 + 折叠抽屉）**：告别九行超长文字复选框堆叠！全端（油猴单页/批量弹窗、电脑扩展批量页与 Popup）统一改为「常用快捷胶囊 + 可折叠“更多排版与筛选”抽屉」分层结构：
  - **默认直接展示最高频 4 项短标签胶囊**：`自动去重`、`跳过无答案`、`仅选项字母`、`仅导出错题`（悬停可看完整说明），视觉高度压缩超过 60%，一打开弹窗即可直接看到题目/作业列表。
  - **低频高级设置收纳进「更多排版与筛选」折叠区**：`章节顺序`、`题型范围`、`紧凑排版`、`挖空速背`、`高亮题眼`、`乱序模拟`、`答对兜底` 默认折叠不占空间，并实时显示「已开 N 项」蓝色角标，完整保留全部功能不减配。

## v0.10.8

### 新增功能与优化
- **新增「答案仅显示选项字母」可选项**：在电脑扩展与油猴脚本的单页/批量面板中均可开启「答案仅显示选项字母（仅 A/B/C/D，不附带正文）」，开启后单选、多选与 B1/共用选项题的紧跟题后答案仅输出纯选项字母（如 `正确答案：C`、`正确答案：ABCD`），不再重复附带选项正文；判断、填空、简答等非字母题型仍保持完整答案显示，全面支持 DOCX / ZIP / 打印 PDF / Markdown / Anki / 复制文本并自动记忆偏好。
- **精简共用选项题重复提示语**：自动清理「`1-3 小题共用以下选项`」等冗余占位提示，让 `【共用备选答案】` 框更清爽。

## v0.10.7

### 新增功能与体验优化
- **完整支持 B1 型题 / 共用选项题（配伍选择题）子小题提取与导出**：新增 [shared-option-utils.js](src/content/shared-option-utils.js)，自动识别 `.B_stem` 下的 `(1) / (2) / (3)` 子小题题干、上下标富文本与配图，将共用备选答案以 `【共用备选答案】` 统一展示一次，并为每道子小题精准匹配 `<dl class="mark_sort">` 中的正确答案与我的作答（自动展开选项文本），完整打通 DOCX / 打印 PDF / Markdown / Anki / 挖空速背 / 错题本精准筛选（仅导出答错的小题）与客观题筛选。
- **已过期试卷默认不勾选 & 新增「跳过无答案题目」可选项**：自动识别考试列表中的 `已过期`（`lookUpPaper`）试卷，默认不勾选且「全选已完成 / 反选」不再误选过期无答案卷（仍保留手动勾选入口）；同时在电脑扩展与油猴脚本的批量/单页设置中新增**「跳过无答案题目（过滤已过期/未公布答案）」**可选项，一键过滤未公布答案或已过期无答案的题目（切换「不含答案」空白卷模式时自动豁免）。

## v0.10.6

### 问题修复
- **修复新版学习通「考试」列表页（`/exam-ans/mooc2/exam/exam-list`）完全识别不到考试条目**：新版考试列表的 `<li>` 不带 `data` 或试卷 `<a>`，而是将 `viewExamAnswer(examId, answerId)`、`lookUpPaper(...)` 与 `goTest(...)` 绑定在内层 `div[onclick]` 上；现已完整解析这三类事件并自动读取页面隐藏域 `#courseId` / `#classId` / `#cpi` / `#openc`，支持多页考试列表自动翻页扫描（`status=0&topicid=0&pageNum=N`）。
- **打通考试详情两跳自动抓取（`exam/test/look → mycourse/transfer → reVersionPaperMarkContentNew`）**：批量抓取已完成考试时自动识别成绩概览页中的「查看试卷详情」中转链接并跟随拉取真实试卷正文，手机油猴与电脑扩展均可在课程「考试」列表一键批量导出全部已完成考试。

## v0.10.5

### 新增功能
- **内置 `font-cxsecret` 反爬加密字体纯本地自动解密**：新增零外部依赖的 TTF 字形指纹解码器（[cxsecret-decoder.js](src/content/cxsecret-decoder.js)）与 20,902 汉字零冲突离线索引表（[cxsecret-table.json](src/content/cxsecret-table.json)），无需联网、不改写原网页 DOM，在导出单页或批量章节测验时自动将超星动态加密的乱码生僻字还原为真正明文汉字，全面打通 DOCX / 打印 PDF / Markdown / Anki / 挖空速背与智能去重。

### 问题修复与优化
- **修复章节测验标题混入「题量 / 满分 / 截止时间」**：按显式优先级提取 `.ceyan_name h3`，导出标题干净显示为「章节练习 1」等纯标题。
- **自动清理题干二次残留题号**：去除原题库自带的二次编号（如 `3. 35.女性生殖系统` → `3. 女性生殖系统`），同时保留 `1.5cm`、`15.6 岁` 等小数内容不误伤。

## v0.10.4

### 问题修复
- **修复章节测验已批阅页（`selectWorkQuestionYiPiYue`）导出只有题干和答案、缺失全部选项**：超星在新版章节测验的选项列表 `<ul class="Zy_ulTop qtDetail">` 与选项正文 `<a><p>` 上标注了 `aria-hidden="true"`（仅用于屏蔽读屏重复朗读，视觉完全可见），此前被文本提取器当作不可见元素误删；现已移除对 `[aria-hidden="true"]` 的误删，完整保留全部选项正文、配图与答案选项映射。

## v0.10.3

### 问题修复
- **修复学生学习页（`studentstudy`）与章节目录页多层同源 iframe 无法检测到导出按钮**：油猴脚本新增同源嵌套 iframe 深度探测（[frame-detect.js](src/userscript/frame-detect.js)），在 `studentstudy` 顶层即可穿透 `knowledge/cards → work/index.html → selectWorkQuestionYiPiYue` 三层 iframe 并自动监听异步 iframe 加载，直接在可视屏右下角弹出导出按钮，彻底解决按钮掉进上万像素自适应 iframe 底部看不见的问题。
- **修复新版章节测验 `mArg` 与多卡片标签（`cardcount` / `changeDisplayContent`）解析漏检**：遍历全部 `mArg = {` / `AttachmentSetting = {` 避免被前置 `mArg = null;` 截断；修复单引号 `iframe[data='{"workid":...}']` 兜底正则；补齐 `input#cardcount`、`changeDisplayContent(num, total)` 第一参数及 `dctN` 标签卡探测，避免漏抓多卡片中的章节测验。
- **优化章节测验已批阅页（`selectWorkQuestionYiPiYue`）题干与标题提取**：优先提取 `.Zy_TItle .qtContent`、`.ceyan_name h3`、`.correctAnswer .answerCon` 与 `.myAnswer .answerCon`，干净去除无标点换行题号与 `【单选题】` 前缀。

## v0.10.2

### 问题修复
- **修复油猴脚本（Tampermonkey / ScriptCat）跨站请求全部报「跨站请求失败」**：Tampermonkey 的 `@connect` 规则不支持 `*.chaoxing.com` 通配符前缀（会被当作字面量导致拒绝 `mooc1.chaoxing.com` 连接）；现已修正为标准根域与子域白名单（`chaoxing.com`、`mooc1.chaoxing.com`、`mooc2-ans.chaoxing.com`、`ananas.chaoxing.com`、`cldisk.com`、`self`），彻底打通新版章节目录跨站抓取与防盗链图片下载。
- **优化跨站错误诊断提示**：透出 `GM_xmlhttpRequest` 的具体拒绝原因，并在遇到权限拦截时立即停止无效重试。

## v0.10.1

### 问题修复
- **修复新版学习通（`mooc2-ans.chaoxing.com`）章节目录批量导出全部报 `HTTP 404`**：新版课程章节页托管在 `mooc2-ans.chaoxing.com`，而实际的章节任务卡（`/mooc-ans/knowledge/cards`）、标签页探测（`studentstudyAjax`）与章节测验接口（`/mooc-ans/api/work`）均部署在 `mooc1.chaoxing.com`；现已自动将 `mooc2-ans` / `mooc2` 域名映射到 `mooc1.chaoxing.com` 并补全 `ktoken` / `originJobId` / `skipHeader` 参数。
- **修复油猴脚本在 `mooc2-ans` 章节目录跨子域抓取 `mooc1` 测验的 CORS 限制**：为油猴批量抓取新增 `createUserscriptHtmlFetcher`，跨子域请求自动走带 Cookie 的 `GM_xmlhttpRequest`（支持中止信号与超时），手机端与桌面油猴均可在新版章节目录稳定批量提取测验。

## v0.10.0

### 新增功能
- **「选择题 → 挖空背诵句」极速过考点模式（Cloze 速记版）**：桌面弹窗、批量工作台与手机油猴均新增「挖空速背句（Cloze）」开关，可将单选、多选、多空填空、判断与简答题智能转换为高密度考点挖空背诵句，跳过干扰选项直击核心考点。
  - **智能医学语义适配**：自动识别并标注「不属于 / 错误 / 除外 / 禁用于」等反向排除题（`[排除]` 醒目标签）；自动将「以上都是 / 均正确」「A和B」等汇总型选项展开为具体考点要点，不再出现无意义的“以上都是”；保留医学上下标（`Ca²⁺`/`β₁`）与 A3/A4 共用题干材料；无答案题自动保留原选项防止丢题。
  - **全格式原生支持**：开启后 **DOCX / ZIP / 打印 PDF / Markdown / Anki 卡片 / 复制文本** 全部自动切换为挖空速背版（紧跟题后时红字加粗下划线内嵌句中，附在文末/不含答案时按词长自动留白下划线，Anki 原生输出 `{{c1::...}}` 挖空模板），并可与题眼高亮、双栏省纸、错题本、乱序自由组合。

### 精简与优化
- **精简导出入口，聚焦纯净导出体验**：移除离线刷题 HTML 导出模式，单页快捷栏精简为整齐的 2×2 网格（复制文本 / Markdown / Anki 卡片 / 打印 PDF），批量导出形式精简为 2+3 对齐网格（合集 DOCX / 独立 ZIP / 打印 PDF / Markdown / Anki），插件体积更小、界面更清爽。
- **架构分层重构**：抽离 `src/shared/` 公共基础层（统一导出配置、文件下载与剪贴板 I/O、HTML 富文本渲染、扩展存储与单页导出执行器）与 `src/batch/batch-controller.js` 批量流程控制器，消除桌面扩展与油猴脚本之间的重复状态机和跨目录耦合，并新增零循环依赖与层级边界自动化守护测试。
- **稳定性与安全加固**：自动过滤非法 XML 1.0 控制字符与孤立代理对防止 Word 损坏；为图片抓取补齐 12 秒超时与 10 MB 体积上限；强化 HTTP 200 登录/验证码风控页识别与分页部分失败降级；修复 Cloze 富文本空白偏移错位并保留纯图选项；补齐图片与任务链接的协议白名单、桌面弹窗防重入锁、打印视图 `afterprint` 自动回收及油猴生命周期退出清理。
- **性能与包体优化**：桌面弹窗自动持久化记忆题眼高亮/省纸双栏/挖空开关；批量抓取列表升级为 O(1) 原地单行状态更新并增加 200 张图片缓存 LRU 上限；桌面扩展升级为 ESM 共享代码分包（`popup` 与 `batch` 共享 `docx` 引擎），扩展压缩包体积大幅瘦身。

## v0.9.0

### 新增功能
- **一键导出「离线互动刷题 HTML（单文件自测卷）」**：单页与批量（桌面扩展与手机油猴）均新增「刷题 HTML」模式，导出零依赖单文件网页，手机/平板/电脑离线双击即可刷题。支持**刷题自测 / 背题速览双模式切换**、单选/多选/判断即时判分、填空/主观题显答自评、实时进度条与正确率统计、按章节/未做/错题/收藏筛选、单题收藏（★）、病例组不拆散乱序重刷，以及 `localStorage` 本地自动断点续刷。
- **全课「章节测验」目录一键批量导出**：现已打通学习通课程「章节」目录页（兼容新版 mooc2 与旧版 mooc1），自动扫描各小节的多标签页任务卡并提取章节测验题目，自动跳过纯视频/无测验小节，实现**作业 + 考试 + 章节测验**全覆盖批量导出。
- **医学“题眼”词自动高亮**：DOCX、打印/PDF 与离线刷题 HTML 均支持开启「高亮医学题眼词」，自动将题干中的「不属于」「错误的是」「除外」「禁用于」「首选」「最常见」等易错限定词加粗标红下划线，刷题一眼避坑。
- **省纸紧凑排版（双栏考卷 + 短选项自动横排）**：DOCX 与打印/PDF 新增「省纸紧凑排版」，开启后自动切换为双栏考卷版式、紧凑 A4 页边距与行距，并将较短选择题选项自动排成 2 列横排，大幅减少打印页数。
- **打印/PDF 与刷题 HTML 离线图片 Base64 内嵌**：复用图片抓取与缓存通道，导出打印/PDF 与离线刷题 HTML 时自动将题目配图转为 Base64 内嵌，彻底解决防盗链裂图或断网无法显示图片的问题。

### 问题修复与优化
- **修复批量乱序 DOCX / ZIP 文件名缺少 `-乱序模拟` 后缀**：与单页及 Markdown 导出命名规则保持完全一致。
- **优化快捷导出栏与批量形式排布**：桌面扩展弹窗与手机油猴单页快捷栏升级为 3+2 对齐网格，批量导出形式升级为 3×2 网格，手机端点击更宽敞舒适。

## v0.8.0

### 新增功能
- **一键打印 / 存为 PDF（考卷印刷风）**：单页与批量均新增「打印/PDF」模式，直接生成 A4 考卷版式（宋体 + Times New Roman、悬挂缩进、彩色答案条、5 列文末答案表与题目配图），一键唤起系统打印或“另存为 PDF”。
- **按题型筛选导出**：单页多题型时提供题型标签自由勾选（如仅导出单选/多选/简答）；批量面板新增「题型范围」（全部题型 / 仅客观题 / 仅主观题）。
- **随机打乱题序（模拟测验）**：单页与批量均支持开启乱序模式，自动以 A3/A4 共用题干病例组为原子单位打乱题序（保证同一病例的小题不被拆散），并自动加上 `-乱序模拟` 文件名后缀。
- **自动深色模式适配**：扩展弹窗、批量工作台与手机油猴弹窗全部支持 `prefers-color-scheme: dark`，跟随系统/浏览器深色主题自动切换护眼暗黑界面。
- **章节测验页面兼容增强**：补充 `.Cy_TItle_p`、`.Zy_TItle`、`.Zy_ulBottom` 与 `.Py_answer` 对错标记识别，提升学习通章节测验查看页兼容性。

## v0.7.2

### 问题修复
- **消除跨 iframe 点击油猴菜单弹出误报提示框**：仅在真正包含题目或作业/考试列表的页面帧内按需注册油猴菜单命令（离开时自动注销），不再在课程外框页（`mooc2-ans.chaoxing.com`）误弹“未检测到题目或作业列表”提示框。
- **修复油猴批量导出标题显示为“作业列表”的问题**：过滤 iframe 通用标题（`作业列表`、`考试列表`等），确保自动继承课程外框捕获的真实课程名（如 `药理学2.0`）用于弹窗标题与导出文件名。

## v0.7.1

### 界面优化
- **修复油猴弹窗左右圆角不对称**：将外层圆角容器与内层滚动区分离（`overflow: hidden` 裁切四角），彻底解决 Windows 滚动条把弹窗右侧上下角“切直”的问题。
- **美化弹窗与列表滚动条**：为油猴弹窗正文与作业清单换上 6px 细半透明圆角滚动条，视觉更接近原生风格。

## v0.7.0

### 新增功能
- **多格式导出 & 刷题闭环**：除现代考卷风 DOCX / ZIP 外，单页与批量均支持一键导出 **Markdown（`.md`）** 与 **Anki 记忆卡（`.txt`）**；Anki 原生保留 `<sup>`/`<sub>`/`<i>`/`<u>` 排版并自动按 `课程名::章节名`、题型与错题打层级标签。
- **单页一键复制文本**：桌面扩展弹窗与手机油猴单页弹窗均新增快捷操作栏（复制文本 / Markdown / Anki 卡片）。
- **批量反选 & 题量实时汇总**：桌面端与油猴端批量面板均新增“反选”按钮、搜索范围内全选，以及已缓存题量与错题数汇总展示。

### 优化与修复
- **智能跨作业去重升级**：对选项内容排序后再生成指纹，可识破学习通随机乱序选项的重复题；纳入共用题干保护病例题（A3/A4）不被误删；合并重复题时自动保留更完整的标准答案与错题标记。
- **批量抓取提速与登录过期提示**：默认并发提升至 3，检测到跳转 `passport2.chaoxing.com` 登录页时明确提示登录已过期。
- **DOCX 文档属性完善**：写入真实文档标题属性（`title`）与作者名 `snowmelt`。

## v0.6.1

### 重要修复
- **修复油猴沙盒打包 DOCX 永久卡死（94%）**：在打包脚本头部优先注入安全的 `setImmediate` 实现，彻底解决 Tampermonkey `Proxy window` 下 `jszip` 内置 `setimmediate` 因 `event.source === window` 恒为 `false` 导致的无限卡死问题。
- **补充图片抓取超时**：为 `GM_xmlhttpRequest` 增加 15 秒超时保护，防止个别失效图片拖慢或阻塞导出。

## v0.6.0

### 新增与修复
- **修复多空填空题只抓第 1 空的问题**：完整支持多个 `.rightAnswerContent` 及学习通 `.mark_fill` 多 `<dd>` 填空结构，保留多段落 `<p>` 换行。
- **医学/英语富文本排版升级**：在真实上下标基础上新增保留 `<i>`/`<em>` 拉丁学名斜体与 `<u>` 题干下划线（含填空与主观题答案）。
- **手机端油猴交互升级**：悬浮球支持上下拖动并记忆位置、新增 `MutationObserver` 动态切页监测、支持油猴菜单呼出、批量列表新增不掉手机键盘的实时搜索框与加密字体提示。
- **GitHub Actions 自动构建发布**：推送到 `main` 自动运行测试、打包并发布最新 `.user.js` 与 `.zip`。
