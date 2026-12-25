import { extractWork } from "./extractor.js";
import { extractPageContext } from "./work-list-extractor.js";

// 挂载到全局供 chrome.scripting.executeScript 跨顶层与 iframe 按需调用
globalThis.__CHAOXING_EXTRACT_WORK__ = () => extractWork(document);
globalThis.__CHAOXING_EXTRACT_PAGE__ = () => extractPageContext(document);
