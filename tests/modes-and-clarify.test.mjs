import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test, after } from "node:test";

import {
  BUILTIN_MODES,
  ensureModesDir,
  getModeById,
  getModesDir,
  loadAllModes,
  parseModeMarkdown,
} from "../src/lib/modes.mjs";
import {
  buildClarifiedOptimizeInstruction,
  buildClarifyInstruction,
  parseClarifyQuestions,
} from "../src/lib/clarify.mjs";

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "po-modes-clarify-"));
const dataDir = path.join(tmpRoot, "data");

after(() => {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

function writeMode(fileName, content) {
  fs.mkdirSync(getModesDir(dataDir), { recursive: true });
  const filePath = path.join(getModesDir(dataDir), fileName);
  fs.writeFileSync(filePath, content, "utf8");
  return filePath;
}

function customModes(list) {
  return list.filter((mode) => mode.source === "custom");
}

// ---------- modes.mjs ----------

test("内置模式包含现有 5 个模式且结构完整", () => {
  assert.equal(BUILTIN_MODES.length, 5);
  assert.deepEqual(
    BUILTIN_MODES.map((mode) => mode.id),
    ["auto", "coding", "analysis", "writing", "four-sentence"],
  );
  assert.deepEqual(
    BUILTIN_MODES.map((mode) => [mode.label, mode.hint]),
    [
      ["智能适配", "按需求复杂度自动决定精简或结构化分段"],
      ["代码工程", "补充范围边界、定位要求、验证标准与自检"],
      ["深度分析", "要求先列假设/引述依据、多视角权衡与结论"],
      ["写作润色", "明确受众、语气、结构与禁绝空话套话"],
      ["4 句话需求", "分 4 框填大白话，实时拼出防返工需求 Prompt，可一键附加懒人防翻车"],
    ],
  );
  for (const mode of BUILTIN_MODES) {
    assert.equal(mode.source, "builtin");
    assert.equal(typeof mode.guidance, "string");
    assert.ok(mode.guidance.trim().length > 0);
  }
});

test("dataDir 为空或 modes 目录不存在时安全返回内置模式", () => {
  for (const dir of ["", null, undefined, path.join(tmpRoot, "not-exists")]) {
    const modes = loadAllModes(dir);
    assert.equal(modes.length, 5);
    assert.deepEqual(modes, BUILTIN_MODES);
    assert.notEqual(modes, BUILTIN_MODES);
  }
});

test("getModesDir 与 ensureModesDir", () => {
  assert.equal(getModesDir("/base/data"), path.join("/base/data", "modes"));
  assert.equal(getModesDir(""), "modes");

  const dir = ensureModesDir(dataDir);
  assert.equal(dir, getModesDir(dataDir));
  assert.ok(fs.statSync(dir).isDirectory());
  assert.doesNotThrow(() => ensureModesDir(dataDir));

  const existing = path.join(dir, "keep.md");
  fs.writeFileSync(existing, "保留我", "utf8");
  ensureModesDir(dataDir);
  assert.equal(fs.readFileSync(existing, "utf8"), "保留我");
  fs.rmSync(dir, { recursive: true, force: true });

  assert.throws(() => ensureModesDir(""), /dataDir/);
});

test("完整 frontmatter：识别 id/label/hint，正文作为 guidance", () => {
  const mode = parseModeMarkdown(
    ['---', 'id: "Code Review"', "label: 代码评审", "hint: 聚焦缺陷与风险", "---", "# 正文里的标题", "", "请逐文件检查并给出风险等级。"].join("\n"),
    "ignored.md",
  );
  assert.deepEqual(mode, {
    id: "custom:code-review",
    label: "代码评审",
    hint: "聚焦缺陷与风险",
    guidance: "# 正文里的标题\n\n请逐文件检查并给出风险等级。",
    source: "custom",
    fileName: "ignored.md",
  });
});

test("frontmatter 别名 title/description、单引号与已带 custom: 前缀的 id", () => {
  const mode = parseModeMarkdown(
    "---\nid: custom:Foo_Bar\ntitle: '翻译助手'\ndescription: \"保持原意\"\n---\n逐句翻译。",
    "whatever.md",
  );
  assert.equal(mode.id, "custom:foo_bar");
  assert.equal(mode.label, "翻译助手");
  assert.equal(mode.hint, "保持原意");
  assert.equal(mode.guidance, "逐句翻译。");
});

test("仅 # 标题：标题作为 label，文件名生成 id", () => {
  const mode = parseModeMarkdown("# 翻译助手\n请把内容翻译成英文。", "My Translator.md");
  assert.equal(mode.id, "custom:my-translator");
  assert.equal(mode.label, "翻译助手");
  assert.equal(mode.hint, "");
  assert.equal(mode.guidance, "# 翻译助手\n请把内容翻译成英文。");
});

test("纯正文：label 回退为去掉 .md 的文件名", () => {
  const mode = parseModeMarkdown("  帮我写一份周报。  \n", "周报助手.md");
  assert.equal(mode.label, "周报助手");
  assert.equal(mode.guidance, "帮我写一份周报。");
  assert.equal(mode.source, "custom");
});

test("空文件或仅有 frontmatter 的文件返回 null", () => {
  assert.equal(parseModeMarkdown("", "empty.md"), null);
  assert.equal(parseModeMarkdown("  \r\n\t", "blank.md"), null);
  assert.equal(parseModeMarkdown("---\nid: a\nlabel: A\n---\n", "front-only.md"), null);
});

test("兼容 CRLF 换行", () => {
  const mode = parseModeMarkdown(
    "---\r\nid: crlf\r\nlabel: \"跨平台\"\r\nhint: 换行兼容\r\n---\r\n第一行\r\n第二行\r\n",
    "crlf-file.md",
  );
  assert.equal(mode.id, "custom:crlf");
  assert.equal(mode.label, "跨平台");
  assert.equal(mode.hint, "换行兼容");
  assert.equal(mode.guidance, "第一行\n第二行");
});

test("未闭合的 frontmatter 按普通正文处理", () => {
  const mode = parseModeMarkdown("---\n正文内容", "dashed.md");
  assert.equal(mode.label, "dashed");
  assert.equal(mode.id, "custom:dashed");
  assert.ok(mode.guidance.startsWith("---"));
});

test("id 清洗：安全 slug，不含路径分隔符或 ..", () => {
  assert.equal(parseModeMarkdown("正文", "../../evil.md").id, "custom:evil");
  assert.equal(parseModeMarkdown("正文", "..md").id.startsWith("custom:"), true);
  assert.equal(parseModeMarkdown("正文", "..md").id.includes(".."), false);

  const front = parseModeMarkdown("---\nid: ../../etc/passwd\nlabel: T\n---\n正文", "x.md");
  assert.equal(front.id, "custom:etc-passwd");
  const backslash = parseModeMarkdown("---\nid: 'a\\\\..\\\\b'\nlabel: T\n---\n正文", "x.md");
  assert.ok(!/[\\/]/.test(backslash.id) && !backslash.id.includes(".."));

  const underscore = parseModeMarkdown("---\nid: ___\nlabel: T\n---\n正文", "x.md");
  assert.ok(/^custom:[a-z0-9_-]+$/.test(underscore.id));
  assert.ok(!underscore.id.includes("___"));
});

test("中文文件名兜底为稳定的 ASCII slug", () => {
  const first = parseModeMarkdown("正文", "翻译模式.md");
  const again = parseModeMarkdown("另一段正文", "翻译模式.md");
  const second = parseModeMarkdown("正文", "总结模式.md");
  assert.match(first.id, /^custom:mode-[a-z0-9]+$/);
  assert.equal(first.id, again.id);
  assert.notEqual(first.id, second.id);
  assert.equal(first.label, "翻译模式");
  assert.match(parseModeMarkdown("正文", "模式1.md").id, /^custom:[a-z0-9_-]+$/);
});

test("loadAllModes：内置在前、自定义在后，按文件名排序并忽略子目录/非 md/隐藏文件", () => {
  fs.rmSync(dataDir, { recursive: true, force: true });
  writeMode("zeta.md", "---\nid: zeta\nlabel: Z\n---\nZ 指导");
  writeMode("alpha.md", "---\nid: alpha\nlabel: A\n---\nA 指导");
  writeMode("notes.txt", "---\nid: txt\n---\n不应被加载");
  writeMode(".hidden.md", "---\nid: hidden\n---\n不应被加载");
  fs.mkdirSync(path.join(getModesDir(dataDir), "nested"), { recursive: true });
  fs.writeFileSync(path.join(getModesDir(dataDir), "nested", "deep.md"), "正文", "utf8");
  fs.mkdirSync(path.join(getModesDir(dataDir), "trap.md"), { recursive: true });

  const modes = loadAllModes(dataDir);
  assert.equal(modes.length, 7);
  assert.deepEqual(modes.slice(0, 5), BUILTIN_MODES);
  assert.deepEqual(
    customModes(modes).map((mode) => mode.id),
    ["custom:alpha", "custom:zeta"],
  );
  assert.equal(customModes(modes)[0].fileName, "alpha.md");
  assert.equal(customModes(modes)[1].guidance, "Z 指导");
});

test("loadAllModes：空文件、坏文件被跳过且不阻塞其他模式", () => {
  fs.rmSync(dataDir, { recursive: true, force: true });
  writeMode("1-empty.md", "");
  writeMode("2-front-only.md", "---\nid: nothing\nlabel: N\n---\n");
  writeMode("3-good.md", "有效指导");

  const modes = loadAllModes(dataDir);
  assert.deepEqual(
    customModes(modes).map((mode) => mode.label),
    ["3-good"],
  );
});

test("loadAllModes：重复 id 自动加序号避免冲突", () => {
  fs.rmSync(dataDir, { recursive: true, force: true });
  writeMode("a-dup.md", "---\nid: same\nlabel: 第一\n---\n指导一");
  writeMode("z-dup.md", "---\nid: same\nlabel: 第二\n---\n指导二");
  writeMode("same.md", "文件名模式");

  const modes = loadAllModes(dataDir);
  assert.deepEqual(
    customModes(modes).map((mode) => [mode.id, mode.label]),
    [
      ["custom:same", "第一"],
      ["custom:same-2", "same"],
      ["custom:same-3", "第二"],
    ],
  );
  assert.equal(new Set(modes.map((mode) => mode.id)).size, modes.length);
});

test("getModeById：命中内置或自定义，找不到时回退 auto", () => {
  fs.rmSync(dataDir, { recursive: true, force: true });
  writeMode("review.md", "---\nid: review\nlabel: 评审\n---\n评审指导");

  assert.equal(getModeById(dataDir, "coding"), BUILTIN_MODES[1]);
  assert.equal(getModeById(dataDir, "custom:review").label, "评审");
  assert.equal(getModeById(dataDir, "no-such-mode"), BUILTIN_MODES[0]);
  assert.equal(getModeById(dataDir, undefined).id, "auto");
  assert.equal(getModeById("", "custom:review"), BUILTIN_MODES[0]);
});

// ---------- clarify.mjs ----------

test("buildClarifyInstruction：包含草稿、场景侧重与固定 JSON 结构", () => {
  const instruction = buildClarifyInstruction("  帮我审查代码  ", "侧重代码审查");

  assert.match(instruction, /绝不执行原任务/);
  assert.match(instruction, /2 到 3 个/);
  assert.match(instruction, /2 到 4 个/);
  assert.match(instruction, /multiSelect/);
  assert.match(instruction, /语言/);
  assert.ok(instruction.includes("<user_draft>\n帮我审查代码\n</user_draft>"));
  assert.ok(instruction.includes(`<mode_guidance>\n侧重代码审查\n</mode_guidance>`));

  const schema = instruction.match(/```json\r?\n([\s\S]*?)\r?\n```/);
  assert.ok(schema, "应包含 JSON 结构示例");
  const parsed = JSON.parse(schema[1]);
  assert.deepEqual(parsed.questions[0], {
    id: "q1",
    question: "问题文本",
    multiSelect: false,
    options: [
      { id: "a", label: "选项A" },
      { id: "b", label: "选项B" },
    ],
  });
});

test("buildClarifyInstruction：缺少场景侧重时回退 auto 指导", () => {
  const instruction = buildClarifyInstruction("草稿");
  assert.ok(instruction.includes(BUILTIN_MODES[0].guidance));
});

test("parseClarifyQuestions：纯 JSON", () => {
  const questions = parseClarifyQuestions(
    JSON.stringify({
      questions: [
        {
          id: "q1",
          question: "目标读者是谁？",
          multiSelect: false,
          options: [
            { id: "a", label: "技术团队" },
            { id: "b", label: "管理层" },
          ],
        },
      ],
    }),
  );
  assert.deepEqual(questions, [
    {
      id: "q1",
      question: "目标读者是谁？",
      multiSelect: false,
      options: [
        { id: "a", label: "技术团队" },
        { id: "b", label: "管理层" },
      ],
    },
  ]);
});

test("parseClarifyQuestions：```json 围栏", () => {
  const raw = "```json\n" + JSON.stringify({ questions: [{ id: "q1", question: "Q?", multiSelect: true, options: [{ id: "a", label: "A" }, { id: "b", label: "B" }] }] }) + "\n```";
  const questions = parseClarifyQuestions(raw);
  assert.equal(questions.length, 1);
  assert.equal(questions[0].multiSelect, true);
});

test("parseClarifyQuestions：前后混入提示语、无围栏标记、裸数组", () => {
  const payload = JSON.stringify({
    questions: [{ id: "q1", question: "Q?", multiSelect: false, options: [{ id: "a", label: "A" }, { id: "b", label: "B" }] }],
  });
  assert.equal(parseClarifyQuestions(`好的，以下是澄清问题：\n${payload}\n希望有帮助！`).length, 1);
  assert.equal(parseClarifyQuestions("```\n" + payload + "\n```").length, 1);
  assert.equal(parseClarifyQuestions(`${payload.split("\n").join(" ")} extra`).length, 1);
  assert.equal(
    parseClarifyQuestions(JSON.stringify([{ question: "Q?", multiSelect: false, options: ["A", "B"] }])).length,
    1,
  );
  const proseBrace = parseClarifyQuestions(`注意 {这里} 不是 JSON。\n${payload}`);
  assert.equal(proseBrace[0].question, "Q?");
});

test("parseClarifyQuestions：options 兼容字符串数组并统一为 { id, label }", () => {
  const questions = parseClarifyQuestions(
    JSON.stringify({
      questions: [
        {
          id: "q1",
          question: "使用哪种语言？",
          multiSelect: false,
          options: ["中文", "英文"],
        },
        {
          id: "q2",
          question: "输出格式？",
          multiSelect: true,
          options: [{ label: "表格" }, { id: "x", label: "列表" }, { id: "x", label: "分点" }],
        },
      ],
    }),
  );
  assert.deepEqual(
    questions.map((question) => question.options),
    [
      [
        { id: "a", label: "中文" },
        { id: "b", label: "英文" },
      ],
      [
        { id: "a", label: "表格" },
        { id: "x", label: "列表" },
        { id: "b", label: "分点" },
      ],
    ],
  );
});

test("parseClarifyQuestions：补齐缺失的题目 id、布尔化 multiSelect、截断到 3 题", () => {
  const make = (n) => ({ question: `问题${n}`, options: ["A", "B"] });
  const questions = parseClarifyQuestions(
    JSON.stringify({
      questions: [
        { ...make(1), multiSelect: "false" },
        { ...make(2), id: "q1" },
        { ...make(3), multiSelect: 1 },
        make(4),
      ],
    }),
  );
  assert.equal(questions.length, 3);
  assert.deepEqual(
    questions.map((question) => question.id),
    ["q1", "q2", "q3"],
  );
  assert.deepEqual(
    questions.map((question) => question.multiSelect),
    [false, false, false],
  );
  assert.deepEqual(
    Object.keys(questions[0]),
    ["id", "question", "multiSelect", "options"],
  );
});

test("parseClarifyQuestions：跳过无效题目，只保留有效题目", () => {
  const questions = parseClarifyQuestions(
    JSON.stringify({
      questions: [
        { id: "q1", question: "", options: ["A", "B"] },
        { id: "q2", question: "选项不足", options: [{ id: "a", label: "只有一个" }] },
        { id: "q3", question: "选项为空", options: [{ id: "a", label: "  " }, ""] },
        "not-a-question",
        { id: "q4", question: "有效题目", multiSelect: false, options: ["甲", "乙"] },
      ],
    }),
  );
  assert.deepEqual(
    questions.map((question) => [question.id, question.question]),
    [["q4", "有效题目"]],
  );
});

test("parseClarifyQuestions：非法输出抛出中文 Error", () => {
  assert.throws(() => parseClarifyQuestions("抱歉，我无法完成这个请求。"), /无法解析澄清结果/);
  assert.throws(() => parseClarifyQuestions(""), /无法解析澄清结果/);
  assert.throws(() => parseClarifyQuestions(null), /无法解析澄清结果/);
  assert.throws(() => parseClarifyQuestions("```json\n{broken}\n```"), /无法解析澄清结果/);
  assert.throws(() => parseClarifyQuestions('{"questions": []}'), /没有有效的问题/);
  assert.throws(() => parseClarifyQuestions('{"questions": "x"}'), /没有有效的问题|questions 数组/);
  assert.throws(() => parseClarifyQuestions('{"foo": 1}'), /questions 数组/);
  assert.throws(
    () => parseClarifyQuestions('{"questions": [{"question": "Q", "options": ["A"]}]}'),
    /没有有效的问题/,
  );
  assert.throws(() => parseClarifyQuestions("42"), /无法解析澄清结果/);
});

test("buildClarifiedOptimizeInstruction：包含原始意图、所选答案、补充说明与零占位符铁律", () => {
  const instruction = buildClarifiedOptimizeInstruction(
    "  帮我写一份周报  ",
    "侧重写作",
    [
      { question: "目标读者是谁？", selectedLabels: ["直属领导"] },
      { question: "包含哪些板块？", selectedLabels: ["本周进展", "下周计划"] },
      { question: "未作答的问题", selectedLabels: [] },
    ],
    "  篇幅控制在 300 字以内  ",
  );

  assert.match(instruction, /绝不执行原任务/);
  assert.match(instruction, /零占位符铁律/);
  assert.match(instruction, /\[粘贴内容\].*\{topic\}.*<your_input>.*___/);
  assert.match(instruction, /正向表达/);
  assert.match(instruction, /Explain the why/);
  assert.match(instruction, /与用户输入一致的语言/);
  assert.match(instruction, /纯净输出/);
  assert.match(instruction, /最外层套 ``` 代码块/);
  assert.match(instruction, /场景侧重】侧重写作/);
  assert.match(instruction, /融入澄清结论/);
  assert.ok(instruction.includes("<user_draft>\n帮我写一份周报\n</user_draft>"));
  assert.ok(
    instruction.includes(
      ["<clarify_answers>", "- 问题：目标读者是谁？；用户选择：直属领导", "- 问题：包含哪些板块？；用户选择：本周进展、下周计划", "</clarify_answers>"].join("\n"),
    ),
  );
  assert.ok(instruction.includes("<extra_note>\n篇幅控制在 300 字以内\n</extra_note>"));
  assert.ok(!instruction.includes("未作答的问题"));
});

test("buildClarifiedOptimizeInstruction：默认参数与空答案也能生成指令", () => {
  const instruction = buildClarifiedOptimizeInstruction("草稿", "侧重分析", []);
  assert.ok(instruction.includes("（用户未作任何澄清选择）"));
  assert.ok(!instruction.includes("<extra_note>"));

  const noMode = buildClarifiedOptimizeInstruction("草稿");
  assert.ok(noMode.includes(BUILTIN_MODES[0].guidance));
  assert.ok(noMode.includes("（用户未作任何澄清选择）"));
});

test("澄清解析结果可直接用于生成最终改写指令", () => {
  const questions = parseClarifyQuestions(
    "```json\n" +
      JSON.stringify({
        questions: [
          { id: "q1", question: "输出什么格式？", multiSelect: false, options: [{ id: "a", label: "Markdown 表格" }, { id: "b", label: "分点列表" }] },
          { id: "q2", question: "覆盖哪些范围？", multiSelect: true, options: [{ id: "a", label: "前端" }, { id: "b", label: "后端" }] },
        ],
      }) +
      "\n```",
  );
  const instruction = buildClarifiedOptimizeInstruction(
    "帮我整理接口文档",
    BUILTIN_MODES[1].guidance,
    [
      { question: questions[0].question, selectedLabels: [questions[0].options[0].label] },
      { question: questions[1].question, selectedLabels: questions[1].options.map((option) => option.label) },
    ],
    "",
  );
  assert.ok(instruction.includes("用户选择：Markdown 表格"));
  assert.ok(instruction.includes("用户选择：前端、后端"));
  assert.ok(instruction.includes(BUILTIN_MODES[1].guidance));
});
