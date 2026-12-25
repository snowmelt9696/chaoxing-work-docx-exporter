import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { extractWork, mergeExtractedWorks, sanitizeFilename } from "../src/content/extractor.js";

test("extractWork handles real homework page A (100 score, hidden standard answer)", () => {
  const page = new JSDOM(`
    <!doctype html><title>作业详情</title>
    <div id="fanyaMarking" class="fanyaMarking TiMu">
      <div class="fanyaMarking_left whiteBg">
        <div class="borderBom padBom20 detailsHead">
          <h2 class="mark_title">临床24级医学伦理学第1次测试</h2>
          <div class="infoHead fl"><span>题量: 10</span><span>满分: 100</span></div>
          <span class="resultNum"><i class="custom-style">100</i>分</span>
        </div>
        <div class="mark_table padTop60 ans-cc fontLabel">
          <div class="mark_item">
            <h2 class="type_tit">一. 单选题（共10题，100分）</h2>
            <div id="question1" class="marBom60 questionLi singleQuesId" data="1">
              <h3 class="mark_name colorDeep">1. <span class="colorShallow">(单选题)</span><span class="qtContent workTextWrap">医学伦理学的核心是</span></h3>
              <ul class="mark_letter colorDeep qtDetail">
                <li class="workTextWrap">A. 医患关系</li>
                <li class="workTextWrap">B. 医疗技术</li>
              </ul>
              <div class="mark_answer">
                <div class="mark_key clearfix">
                  <span class="colorDeep"><i class="fontWeight">我的答案:</i><span class="stuAnswerContent">A</span></span>
                  <span class="element-invisible-hidden">:医患关系; </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="fanyaMarking_right" id="rightHeight">
        <div class="topicNumber"><ul class="topicNumber_list"><li id="answerSheet1" data="1">1</li></ul></div>
      </div>
    </div>
  `);

  const work = extractWork(page.window.document);
  assert.equal(work.documentTitle, "临床24级医学伦理学第1次测试");
  assert.equal(work.isFullScore, true);
  assert.equal(work.questions.length, 1);
  assert.equal(work.questions[0].answer, "");
  assert.equal(work.questions[0].myAnswer, "A：医患关系");
  assert.equal(work.questions[0].isMyAnswerCorrect, true);
  assert.equal(work.stats.withStandardAnswer, 0);
  assert.equal(work.stats.withCorrectMyAnswerFallback, 1);
});

test("extractWork handles real homework page B/C (single + judge + hidden nodes + analysis)", () => {
  const page = new JSDOM(`
    <!doctype html><title>作业详情</title>
    <div id="fanyaMarking" class="fanyaMarking TiMu">
      <div class="borderBom padBom20 detailsHead">
        <h2 class="mark_title">临床24级医学伦理学第3次测试</h2>
      </div>
      <div class="mark_table padTop60 ans-cc fontLabel">
        <div class="mark_item">
          <h2 class="type_tit">一. 单选题（共6题，54.5分）</h2>
          <div id="question101" class="marBom60 questionLi singleQuesId" data="101">
            <h3 class="mark_name colorDeep">1. <span class="colorShallow">(单选题)</span><span class="qtContent">Apgar评分10分提示</span></h3>
            <ul class="mark_letter colorDeep qtDetail">
              <li>A. 正常新生儿</li>
              <li>B. 轻度窒息（4-7分）</li>
              <li>C. 维生素 B. 族缺乏（5分钟内评估）</li>
            </ul>
            <div class="mark_answer">
              <div class="mark_key clearfix">
                <span><i>我的答案:</i><span class="stuAnswerContent">B</span></span>
                <span class="element-invisible-hidden">:轻度窒息（4-7分）; </span>
                <span><i>正确答案:</i><span class="rightAnswerContent">A</span></span>
                <span class="element-invisible-hidden">:正常新生儿; </span>
              </div>
              <div class="mark_score"><div class="mark_judge_name"><span class="marking_cuo"></span></div></div>
              <div class="analysisDiv"><div class="analysis"><i>答案解析：</i><span class="qtAnalysis">A. 正常新生儿为8-10分。</span></div></div>
            </div>
          </div>
        </div>
        <div class="mark_item">
          <h2 class="type_tit">二. 判断题（共5题，45.5分）</h2>
          <div id="question102" class="marBom60 questionLi singleQuesId" data="102">
            <h3 class="mark_name colorDeep">7. <span class="colorShallow">(判断题)</span><span class="qtContent">临床诊断伦理包括问诊伦理。</span></h3>
            <ul class="mark_letter colorDeep qtDetail">
              <li>A. 对</li>
              <li>B. 错</li>
            </ul>
            <div class="mark_answer">
              <div class="mark_key clearfix">
                <span><i>我的答案:</i><span class="stuAnswerContent">错</span></span>
                <span><i>正确答案:</i><span class="rightAnswerContent">错</span></span>
              </div>
              <div class="mark_score"><div class="mark_judge_name"><span class="marking_dui"></span></div></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `);

  const work = extractWork(page.window.document);
  assert.equal(work.questions.length, 2);
  assert.deepEqual(work.questions[0].options, [
    "A. 正常新生儿",
    "B. 轻度窒息（4-7分）",
    "C. 维生素 B. 族缺乏（5分钟内评估）"
  ]);
  assert.equal(work.questions[0].answer, "A：正常新生儿");
  assert.equal(work.questions[0].answerCompact, "A");
  assert.equal(work.questions[0].isMyAnswerCorrect, false);

  assert.equal(work.questions[1].type, "判断题");
  assert.equal(work.questions[1].answer, "错");
  assert.equal(work.questions[1].answerCompact, "错");
  assert.equal(work.questions[1].isMyAnswerCorrect, true);
  assert.deepEqual(work.stats.distinctTypes, ["单选题", "判断题"]);
});

test("extractWork handles real exam page (score prefix, blank parens, unified answer text)", () => {
  const page = new JSDOM(`
    <!doctype html><title>查看详情</title>
    <div id="fanyaMarking" class="fanyaMarking TiMu">
      <div class="borderBom padBom20 detailsHead">
        <h2 class="mark_title">第2次阶段性考试</h2>
      </div>
      <div class="mark_table padTop60">
        <div class="mark_item ans-cc">
          <h2 class="type_tit">一. 单选题（共 40 题，100.0 分）</h2>
          <div id="question886" class="marBom60 questionLi scroll_886" data="886">
            <h3 class="mark_name colorDeep">1. <span class="colorShallow">(单选题, 2.5 分)</span> <span class="qtContent">心肌顿抑的发生与下列哪项无关 （        ）</span></h3>
            <ul class="mark_letter colorDeep qtDetail">
              <li>A. 自由基增多</li>
              <li>B. ATP减少</li>
              <li>C. 钙超载</li>
            </ul>
            <div class="mark_answer">
              <div class="mark_key clearfix">
                <span><i>我的答案:</i><span class="stuAnswerContent">A</span></span>
                <span><i>正确答案:</i><span class="rightAnswerContent">C</span></span>
              </div>
              <div class="mark_score"><div class="mark_judge_name"><span class="marking_cuo"></span></div></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `);

  const work = extractWork(page.window.document);
  assert.equal(work.documentTitle, "第2次阶段性考试");
  assert.equal(work.questions[0].title, "心肌顿抑的发生与下列哪项无关 （    ）");
  assert.equal(work.questions[0].answer, "C：钙超载");
  assert.equal(work.questions[0].answerCompact, "C");
});

test("extractWork handles multi-choice ABCD, fill-in-the-blank, short answer, fullwidth dots and semicolons", () => {
  const page = new JSDOM(`
    <div class="questionLi" data-questionid="1">
      <div class="mark_name">1. (多选题, 2.0分) 下列哪些属于操作系统？</div>
      <ul class="mark_letter">
        <li>A．Linux；内核</li>
        <li>B．Windows</li>
        <li>C．macOS</li>
      </ul>
      <div class="rightAnswerContent">ABC</div>
    </div>
    <div class="questionLi" data-questionid="2">
      <div class="mark_name">2. (填空题, 2.0分) 中国的首都是<input type="text">。</div>
      <div class="rightAnswer">正确答案：(1) 北京</div>
    </div>
    <div class="questionLi" data-questionid="3">
      <div class="mark_name">3. (简答题, 5.0分) 简述休克早期微循环变化。</div>
      <div class="reference-answer">参考答案：微动脉收缩，灌流减少；动静脉吻合支开放。</div>
    </div>
  `);

  const work = extractWork(page.window.document);
  assert.equal(work.questions.length, 3);
  assert.equal(work.questions[0].title, "下列哪些属于操作系统？");
  assert.deepEqual(work.questions[0].options, ["A. Linux；内核", "B. Windows", "C. macOS"]);
  assert.equal(work.questions[0].answerCompact, "ABC");
  assert.equal(work.questions[0].answer, "ABC（A. Linux；内核；B. Windows；C. macOS）");

  assert.equal(work.questions[1].title, "中国的首都是 ______ 。");
  assert.equal(work.questions[1].answer, "(1) 北京");

  assert.equal(work.questions[2].answer, "微动脉收缩，灌流减少；动静脉吻合支开放。");
});

test("extractWork ignores sidebar cards, hidden text, .TiMu nesting, and renumbers after empty skip", () => {
  const page = new JSDOM(
    `
    <aside class="topicNumber">
      <a class="question-item" data-questionid="901">1</a>
      <a class="question-item" data-questionid="902">2</a>
    </aside>
    <div class="questionLi" data-questionid="5">
      <div class="TiMu">
        <div class="Cy_TItle">1. 下列描述正确的是<span style="display:none">隐藏干扰</span><img src="/img/ecg.png" width="400" height="200" alt="心电图"></div>
        <ul class="Zy_ul">
          <li>A. 选项一<img src="https://p.ananas.chaoxing.com/opt-a.png" width="120" height="80"></li>
          <li>B. 选项二 我的答案:A :选项一;</li>
        </ul>
        <div class="rightAnswer">正确答案：A</div>
      </div>
    </div>
    <div class="questionLi" data-questionid="6"><div class="mark_name"></div></div>
    <div class="questionLi" data-questionid="7">
      <div class="mark_name">3. (单选题) <span class="font-cxsecret">第二题</span></div>
      <ul class="answer_list"><li>A. 甲</li><li>B. 乙</li></ul>
      <div class="rightAnswer">正确答案：B</div>
    </div>
  `,
    { url: "https://mooc1.chaoxing.com/mooc-ans/mooc2/work/view" }
  );

  const work = extractWork(page.window.document);
  assert.equal(work.questions.length, 2);
  assert.equal(work.questions[0].number, 1);
  assert.equal(work.questions[1].number, 2);
  assert.equal(work.questions[0].title, "下列描述正确的是");
  assert.equal(work.questions[0].titleImages.length, 1);
  assert.equal(work.questions[0].titleImages[0].src, "https://mooc1.chaoxing.com/img/ecg.png");
  assert.deepEqual(work.questions[0].options, ["A. 选项一", "B. 选项二"]);
  assert.equal(work.questions[0].optionItems[0].images.length, 1);
  assert.equal(work.stats.imageCount, 2);
  assert.equal(work.stats.hasEncryptedFont, true);
});

test("mergeExtractedWorks picks the frame with extracted questions", () => {
  const merged = mergeExtractedWorks([
    { questions: [] },
    { documentTitle: "子帧测验", questions: [{ number: 1, title: "Q1" }] }
  ]);
  assert.equal(merged.documentTitle, "子帧测验");
});

test("extractWork preserves medical super/subscripts and shared clinical case passages (A3/A4)", () => {
  const page = new JSDOM(`
    <div class="questionLi" data-questionid="500">
      <div class="mark_name">（1~2题共用题干）患者，男，62岁，血气提示 PaO<sub>2</sub> 降低，Ca<sup>2+</sup> 异常。</div>
      <div class="question-item" data-questionid="501">
        <div class="mark_name">1. (单选题) 该患者应优先阻断哪种受体？</div>
        <ul class="mark_letter">
          <li>A. β<sub>1</sub>受体</li>
          <li>B. H<sub>2</sub>O 通道</li>
        </ul>
        <div class="mark_key">
          <span><i>我的答案:</i><span class="stuAnswerContent">A</span></span>
          <span><i>正确答案:</i><span class="rightAnswerContent">A</span></span>
        </div>
        <div class="mark_score"><span class="marking_dui"></span></div>
      </div>
      <div class="question-item" data-questionid="502">
        <div class="mark_name">2. (单选题) 下列关于 Ca<sup>2+</sup> 叙述正确的是</div>
        <ul class="mark_letter">
          <li>A. 参与心肌收缩</li>
          <li>B. 无生理作用</li>
        </ul>
        <div class="mark_key">
          <span><i>我的答案:</i><span class="stuAnswerContent">B</span></span>
          <span><i>正确答案:</i><span class="rightAnswerContent">A</span></span>
        </div>
        <div class="mark_score"><span class="marking_cuo"></span></div>
      </div>
    </div>
  `);

  const work = extractWork(page.window.document);
  assert.equal(work.questions.length, 2);
  assert.match(work.questions[0].sharedContext.text, /患者，男，62岁/);
  assert.ok(work.questions[0].sharedContext.runs.some((r) => r.subScript && r.text === "2"));
  assert.ok(work.questions[0].sharedContext.runs.some((r) => r.superScript && r.text === "2+"));
  assert.ok(work.questions[0].optionItems[0].textRuns.some((r) => r.subScript && r.text === "1"));
  assert.ok(work.questions[0].answerRuns.some((r) => r.subScript && r.text === "1"));
  assert.ok(work.questions[1].titleRuns.some((r) => r.superScript && r.text === "2+"));
  assert.equal(work.questions[0].isMyAnswerWrong, false);
  assert.equal(work.questions[1].isMyAnswerWrong, true);
  assert.equal(work.stats.wrongCount, 1);
});

test("sanitizeFilename handles invalid characters, trailing dots and Windows reserved names", () => {
  assert.equal(sanitizeFilename("课程: 第一章/测试?"), "课程- 第一章-测试-");
  assert.equal(sanitizeFilename("测试作业... "), "测试作业");
  assert.equal(sanitizeFilename("CON"), "CON_");
});
