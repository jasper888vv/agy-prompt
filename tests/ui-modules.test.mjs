import test from "node:test";
import assert from "node:assert/strict";

import {
  escapeHtml,
  tokenizeForDiff,
  computeTextDiff,
  renderDiffViewHtml,
} from "../src/ui/diff.js";
import {
  toggleClarifyOption,
  hasAnyClarifySelection,
  collectClarifyAnswers,
  renderClarifyCardHtml,
} from "../src/ui/clarify-panel.js";

const questions = [
  {
    id: "q1",
    question: "这段 Prompt 的主要用途是？",
    multiSelect: false,
    options: [
      { id: "a", label: "写作辅助" },
      { id: "b", label: "代码生成" },
    ],
  },
  {
    id: "q2",
    question: "希望强化哪些方面？",
    multiSelect: true,
    options: [
      { id: "x", label: "结构清晰" },
      { id: "y", label: "示例丰富" },
      { id: "z", label: "约束严格" },
    ],
  },
];

// 拼接 equal+del 应还原 before，拼接 equal+add 应还原 after
function joinChunks(chunks, types) {
  return chunks.filter((c) => types.includes(c.type)).map((c) => c.text).join("");
}

function assertReconstructs(before, after, chunks) {
  assert.equal(joinChunks(chunks, ["equal", "del"]), before);
  assert.equal(joinChunks(chunks, ["equal", "add"]), after);
}

function assertMerged(chunks) {
  for (let i = 1; i < chunks.length; i++) {
    assert.notEqual(chunks[i].type, chunks[i - 1].type, "相邻 chunk 类型不应相同");
  }
}

// ---------- escapeHtml ----------

test("escapeHtml 转义五种特殊字符", () => {
  assert.equal(escapeHtml(`<a href="x" title='y'>&</a>`), "&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;");
  assert.equal(escapeHtml("中文 空格\n换行"), "中文 空格\n换行");
  assert.equal(escapeHtml(null), "");
  assert.equal(escapeHtml(undefined), "");
  assert.equal(escapeHtml(123), "123");
});

// ---------- tokenizeForDiff ----------

test("tokenizeForDiff 切分中英文混排并保留换行与连续空白", () => {
  assert.deepEqual(tokenizeForDiff("我爱 GPT-4，很好。"), ["我", "爱", " ", "GPT", "-", "4", "，", "很", "好", "。"]);
  assert.deepEqual(tokenizeForDiff("a  b\n\n   c"), ["a", "  ", "b", "\n", "\n", "   ", "c"]);
  assert.deepEqual(tokenizeForDiff(""), []);
  assert.deepEqual(tokenizeForDiff(null), []);
  assert.equal(tokenizeForDiff("第一行 hello\n第二行 world").join(""), "第一行 hello\n第二行 world");
});

// ---------- computeTextDiff ----------

test("完全相同的文本：无变化且统计为 0", () => {
  const text = "请帮我写一封邮件。\nThanks, 中文 English.";
  const { chunks, stats } = computeTextDiff(text, text);
  assert.equal(stats.hasChanges, false);
  assert.equal(stats.addedChars, 0);
  assert.equal(stats.removedChars, 0);
  assert.ok(stats.unchangedChars > 0);
  assert.deepEqual(chunks, [{ type: "equal", text }]);
});

test("中文局部新增：精确到单字", () => {
  const { chunks, stats } = computeTextDiff("我爱苹果", "我爱吃苹果");
  assert.deepEqual(chunks, [
    { type: "equal", text: "我爱" },
    { type: "add", text: "吃" },
    { type: "equal", text: "苹果" },
  ]);
  assert.equal(stats.addedChars, 1);
  assert.equal(stats.removedChars, 0);
  assert.equal(stats.unchangedChars, 4);
  assert.equal(stats.hasChanges, true);
});

test("中文局部删除", () => {
  const { chunks, stats } = computeTextDiff("我今天要去北京开会", "我今天要去开会");
  assert.deepEqual(chunks, [
    { type: "equal", text: "我今天要去" },
    { type: "del", text: "北京" },
    { type: "equal", text: "开会" },
  ]);
  assert.equal(stats.removedChars, 2);
  assert.equal(stats.addedChars, 0);
});

test("英文按单词对比，删除排在新增之前", () => {
  const { chunks } = computeTextDiff("I like cats", "I love dogs");
  assertReconstructs("I like cats", "I love dogs", chunks);
  assertMerged(chunks);
  const types = chunks.map((c) => `${c.type}:${c.text}`);
  assert.ok(types.indexOf("del:like") < types.indexOf("add:love"));
  assert.ok(types.indexOf("del:cats") < types.indexOf("add:dogs"));
});

test("删改混合：多行文本", () => {
  const before = "角色：资深翻译\n任务：把中文翻译成英文\n语气：正式";
  const after = "角色：资深译者\n任务：把中文翻译成地道的英文\n输出：保留术语表";
  const { chunks, stats } = computeTextDiff(before, after);
  assertReconstructs(before, after, chunks);
  assertMerged(chunks);
  assert.equal(stats.hasChanges, true);
  assert.deepEqual(chunks, [
    { type: "equal", text: "角色：资深" },
    { type: "del", text: "翻" },
    { type: "equal", text: "译" },
    { type: "add", text: "者" },
    { type: "equal", text: "\n任务：把中文翻译成" },
    { type: "add", text: "地道的" },
    { type: "equal", text: "英文\n" },
    { type: "del", text: "语气" },
    { type: "add", text: "输出" },
    { type: "equal", text: "：" },
    { type: "del", text: "正式" },
    { type: "add", text: "保留术语表" },
  ]);
  assert.equal(stats.addedChars, 11);
  assert.equal(stats.removedChars, 5);
});

test("纯新增与纯删除", () => {
  const onlyAdd = computeTextDiff("hello", "hello world");
  assert.deepEqual(onlyAdd.chunks, [
    { type: "equal", text: "hello" },
    { type: "add", text: " world" },
  ]);
  assert.equal(onlyAdd.stats.addedChars, 6);

  const onlyDel = computeTextDiff("hello world", "hello");
  assert.deepEqual(onlyDel.chunks, [
    { type: "equal", text: "hello" },
    { type: "del", text: " world" },
  ]);
  assert.equal(onlyDel.stats.removedChars, 6);
});

test("空字符串边界", () => {
  const bothEmpty = computeTextDiff("", "");
  assert.deepEqual(bothEmpty.chunks, []);
  assert.deepEqual(bothEmpty.stats, { addedChars: 0, removedChars: 0, unchangedChars: 0, hasChanges: false });

  const fromEmpty = computeTextDiff("", "新内容");
  assert.deepEqual(fromEmpty.chunks, [{ type: "add", text: "新内容" }]);
  assert.equal(fromEmpty.stats.addedChars, 3);
  assert.equal(fromEmpty.stats.hasChanges, true);

  const toEmpty = computeTextDiff("旧内容", "");
  assert.deepEqual(toEmpty.chunks, [{ type: "del", text: "旧内容" }]);
  assert.equal(toEmpty.stats.removedChars, 3);

  assert.deepEqual(computeTextDiff(null, undefined).chunks, []);
});

test("lenA * lenB 恰好等于 360000 时仍走词元级 LCS", () => {
  const before = "甲".repeat(599) + "乙";
  const after = "甲".repeat(600);
  const { chunks } = computeTextDiff(before, after);
  assert.deepEqual(chunks, [
    { type: "equal", text: "甲".repeat(599) },
    { type: "del", text: "乙" },
    { type: "add", text: "甲" },
  ]);
});

test("lenA * lenB 超过 360000 时降级为行级 LCS", () => {
  const before = "甲".repeat(650) + "\n结束";
  const after = "甲".repeat(650) + "乙\n结束";
  const { chunks, stats } = computeTextDiff(before, after);
  assertReconstructs(before, after, chunks);
  assertMerged(chunks);
  // 行级：整行删除后整行新增，最后一行保持不变
  assert.deepEqual(
    chunks.map((c) => c.type),
    ["del", "add", "equal"],
  );
  assert.equal(chunks[2].text, "结束");
  assert.equal(stats.hasChanges, true);
});

test("超长文本自动降级且不超时", { timeout: 5000 }, () => {
  const lines = Array.from({ length: 1500 }, (_, i) => `第${i + 1}行 请总结这段内容 summary`);
  const before = lines.join("\n");
  const afterLines = lines
    .filter((_, i) => i !== 700)
    .map((line, i) => (i === 300 ? line + " 额外要求" : line));
  afterLines.push("新增的最后一行");
  const after = afterLines.join("\n");

  const startedAt = performance.now();
  const { chunks, stats } = computeTextDiff(before, after);
  const elapsed = performance.now() - startedAt;

  assert.ok(elapsed < 2000, `耗时 ${elapsed.toFixed(1)}ms`);
  assertReconstructs(before, after, chunks);
  assertMerged(chunks);
  assert.equal(stats.hasChanges, true);
  assert.ok(chunks.some((c) => c.type === "del" && c.text.includes("第701行")));
  assert.ok(chunks.some((c) => c.type === "add" && c.text.includes("额外要求")));
});

// ---------- renderDiffViewHtml ----------

test("renderDiffViewHtml 渲染统计栏与增删标记", () => {
  const html = renderDiffViewHtml("我爱苹果", "我爱吃红苹果");
  assert.ok(html.startsWith('<div class="diff-view">'));
  assert.ok(html.endsWith("</div>"));
  assert.ok(html.includes('<div class="diff-summary">'));
  assert.ok(html.includes("对比：原草稿 → 优化后"));
  assert.ok(html.includes('<span class="diff-stat-add">+2 字</span>'));
  assert.ok(html.includes('<span class="diff-stat-del">-0 字</span>'));
  assert.ok(html.includes('<div class="diff-body">'));
  assert.ok(html.includes('<span class="diff-equal">我爱</span>'));
  assert.ok(html.includes('<ins class="diff-add">吃红</ins>'));
  assert.ok(html.includes('<span class="diff-equal">苹果</span>'));
  assert.ok(!html.includes("diff-empty"));
});

test("renderDiffViewHtml 渲染删除标记并保留换行", () => {
  const html = renderDiffViewHtml("第一行\n删除我\n第三行", "第一行\n第三行");
  assert.ok(html.includes('<span class="diff-equal">第一行</span><del class="diff-del">\n删除我</del><span class="diff-equal">\n第三行</span>'));
});

test("renderDiffViewHtml 无变化时展示空状态", () => {
  const html = renderDiffViewHtml("相同内容", "相同内容");
  assert.ok(html.includes('<div class="diff-empty">优化前后内容一致，未检测到改动</div>'));
  assert.ok(html.includes('<span class="diff-stat-add">+0 字</span>'));
  assert.ok(html.includes('<span class="diff-stat-del">-0 字</span>'));
  assert.ok(!html.includes("diff-add\">"));
  assert.ok(!html.includes("diff-del\""));
});

test("renderDiffViewHtml 支持自定义标签", () => {
  const html = renderDiffViewHtml("a", "b", { beforeLabel: "初稿", afterLabel: "第二版" });
  assert.ok(html.includes("对比：初稿 → 第二版"));
});

test("renderDiffViewHtml 对所有用户文本做 XSS 转义", () => {
  const payload = `<script>alert("x")</script>`;
  const html = renderDiffViewHtml(payload, `${payload}'&<img src=x onerror=alert(1)>`, {
    beforeLabel: `<b>before</b>`,
    afterLabel: `"after"`,
  });
  assert.ok(!html.includes("<script>"));
  assert.ok(!html.includes("<img"));
  assert.ok(!html.includes("<b>before"));
  assert.ok(html.includes(`<span class="diff-equal">&lt;script&gt;alert(&quot;x&quot;)&lt;/script</span>`));
  assert.ok(html.includes(`<ins class="diff-add">&gt;&#39;&amp;&lt;img src=x onerror=alert(1)</ins>`));
  assert.ok(html.includes(`<span class="diff-equal">&gt;</span>`));
  assert.ok(html.includes("对比：&lt;b&gt;before&lt;/b&gt; → &quot;after&quot;"));
});

// ---------- toggleClarifyOption ----------

test("单选：选中、切换到其他选项、再次点击反选", () => {
  let selections = {};
  selections = toggleClarifyOption(questions, selections, "q1", "a");
  assert.deepEqual(selections, { q1: ["a"] });

  selections = toggleClarifyOption(questions, selections, "q1", "b");
  assert.deepEqual(selections, { q1: ["b"] });

  selections = toggleClarifyOption(questions, selections, "q1", "b");
  assert.deepEqual(selections, { q1: [] });
});

test("多选：追加与移除", () => {
  let selections = {};
  selections = toggleClarifyOption(questions, selections, "q2", "x");
  selections = toggleClarifyOption(questions, selections, "q2", "z");
  assert.deepEqual(selections, { q2: ["x", "z"] });

  selections = toggleClarifyOption(questions, selections, "q2", "x");
  assert.deepEqual(selections, { q2: ["z"] });

  selections = toggleClarifyOption(questions, selections, "q2", "z");
  assert.deepEqual(selections, { q2: [] });
});

test("不同题目的选择互不影响", () => {
  let selections = toggleClarifyOption(questions, {}, "q1", "a");
  selections = toggleClarifyOption(questions, selections, "q2", "y");
  assert.deepEqual(selections, { q1: ["a"], q2: ["y"] });
  selections = toggleClarifyOption(questions, selections, "q2", "y");
  assert.deepEqual(selections, { q1: ["a"], q2: [] });
});

test("纯函数：不修改原 selections 及其内部数组", () => {
  const original = { q1: ["a"], q2: ["x", "y"] };
  const snapshot = structuredClone(original);

  const single = toggleClarifyOption(questions, original, "q1", "b");
  const multi = toggleClarifyOption(questions, original, "q2", "y");

  assert.deepEqual(original, snapshot);
  assert.notEqual(single, original);
  assert.notEqual(multi, original);
  assert.deepEqual(single, { q1: ["b"], q2: ["x", "y"] });
  assert.deepEqual(multi, { q1: ["a"], q2: ["x"] });
  assert.deepEqual(original, snapshot);
});

test("未知题目 id 返回等价的新对象", () => {
  const original = { q1: ["a"] };
  const result = toggleClarifyOption(questions, original, "nope", "a");
  assert.deepEqual(result, { q1: ["a"] });
  assert.notEqual(result, original);
});

// ---------- hasAnyClarifySelection ----------

test("hasAnyClarifySelection 判断是否存在有效输入", () => {
  assert.equal(hasAnyClarifySelection({}), false);
  assert.equal(hasAnyClarifySelection({ q1: [] }), false);
  assert.equal(hasAnyClarifySelection({ q1: ["a"] }), true);
  assert.equal(hasAnyClarifySelection({ q1: [] }, "   "), false);
  assert.equal(hasAnyClarifySelection({}, " 补充说明 "), true);
  assert.equal(hasAnyClarifySelection({ q1: [] }, null), false);
  assert.equal(hasAnyClarifySelection(undefined, undefined), false);
});

// ---------- collectClarifyAnswers ----------

test("collectClarifyAnswers 映射选项 id 与 label", () => {
  let selections = toggleClarifyOption(questions, {}, "q1", "b");
  selections = toggleClarifyOption(questions, selections, "q2", "z");
  selections = toggleClarifyOption(questions, selections, "q2", "x");

  const result = collectClarifyAnswers(questions, selections, "  请更简洁  ");
  assert.deepEqual(result, {
    answers: [
      { questionId: "q1", question: "这段 Prompt 的主要用途是？", selectedIds: ["b"], selectedLabels: ["代码生成"] },
      {
        questionId: "q2",
        question: "希望强化哪些方面？",
        selectedIds: ["x", "z"],
        selectedLabels: ["结构清晰", "约束严格"],
      },
    ],
    extraNote: "请更简洁",
  });
});

test("collectClarifyAnswers 跳过未选或选中无效选项的题目", () => {
  const result = collectClarifyAnswers(
    questions,
    { q1: [], q2: ["nope", "y"], qUnknown: ["a"] },
    null,
  );
  assert.deepEqual(result, {
    answers: [{ questionId: "q2", question: "希望强化哪些方面？", selectedIds: ["y"], selectedLabels: ["示例丰富"] }],
    extraNote: "",
  });
  assert.deepEqual(collectClarifyAnswers(questions, {}).answers, []);
});

// ---------- renderClarifyCardHtml ----------

test("renderClarifyCardHtml 渲染题干、徽标与选项属性", () => {
  const selections = { q1: ["a"], q2: ["y", "z"] };
  const html = renderClarifyCardHtml(questions, selections);

  assert.equal((html.match(/class="clarify-question"/g) || []).length, 2);
  assert.ok(html.includes('class="clarify-q-title"'));
  assert.ok(html.includes('<span class="clarify-q-text">这段 Prompt 的主要用途是？</span>'));
  assert.ok(html.includes('<span class="clarify-badge">单选</span>'));
  assert.ok(html.includes('<span class="clarify-badge">多选</span>'));

  const expected = [
    ["q1", "a", true],
    ["q1", "b", false],
    ["q2", "x", false],
    ["q2", "y", true],
    ["q2", "z", true],
  ];
  for (const [qid, optId, selected] of expected) {
    const cls = `class="clarify-opt${selected ? " is-selected" : ""}"`;
    assert.ok(
      html.includes(
        `<button type="button" ${cls} data-clarify-q="${qid}" data-clarify-opt="${optId}" aria-pressed="${selected}">`,
      ),
      `缺少选项 ${qid}/${optId}`,
    );
  }
  assert.equal((html.match(/class="clarify-opt"/g) || []).length, 2);
  assert.equal((html.match(/class="clarify-opt is-selected"/g) || []).length, 3);
  assert.ok(html.includes(">代码生成</button>"));
  assert.ok(html.includes(">示例丰富</button>"));
  assert.ok(html.includes(">约束严格</button>"));
});

test("renderClarifyCardHtml 渲染补充输入框", () => {
  const html = renderClarifyCardHtml(questions, {}, { extraNote: "更正式" });
  assert.ok(
    html.includes(
      '<input id="clarifyExtraInput" class="clarify-extra-input" type="text" value="更正式" placeholder="可选：补充一句额外要求…" />',
    ),
  );
});

test("renderClarifyCardHtml 渲染操作按钮", () => {
  const html = renderClarifyCardHtml(questions, { q1: ["a"] });
  assert.ok(html.includes('<div class="actions-row">'));
  assert.ok(
    html.includes(
      '<button id="btnClarifyGenerate" class="btn btn-primary" type="button">✨ 根据选项生成 Prompt</button>',
    ),
  );
  assert.ok(html.includes('<button id="btnClarifyCancel" class="btn btn-ghost" type="button">取消澄清</button>'));
});

test("无任何选择或补充时生成按钮为 disabled", () => {
  const none = renderClarifyCardHtml(questions, {});
  assert.ok(
    none.includes(
      '<button id="btnClarifyGenerate" class="btn btn-primary" type="button" disabled>✨ 根据选项生成 Prompt</button>',
    ),
  );
  assert.ok(!none.includes('id="btnClarifyCancel" class="btn btn-ghost" type="button" disabled'));

  const emptyArrays = renderClarifyCardHtml(questions, { q1: [], q2: [] }, { extraNote: "   " });
  assert.ok(emptyArrays.includes('id="btnClarifyGenerate" class="btn btn-primary" type="button" disabled'));
});

test("有选择或仅填写补充说明时生成按钮可用", () => {
  const selected = renderClarifyCardHtml(questions, { q2: ["x"] });
  assert.ok(
    selected.includes(
      '<button id="btnClarifyGenerate" class="btn btn-primary" type="button">✨ 根据选项生成 Prompt</button>',
    ),
  );

  const noteOnly = renderClarifyCardHtml(questions, {}, { extraNote: " 只需要一句话 " });
  assert.ok(
    noteOnly.includes(
      '<button id="btnClarifyGenerate" class="btn btn-primary" type="button">✨ 根据选项生成 Prompt</button>',
    ),
  );
});

test("busy 状态下所有控件均为 disabled", () => {
  const html = renderClarifyCardHtml(questions, { q1: ["a"] }, { extraNote: "备注", busy: true });
  assert.equal((html.match(/<button[^>]* disabled>/g) || []).length, 2 + 5);
  assert.ok(html.includes('id="btnClarifyGenerate" class="btn btn-primary" type="button" disabled'));
  assert.ok(html.includes('id="btnClarifyCancel" class="btn btn-ghost" type="button" disabled'));
  assert.ok(html.includes('value="备注" placeholder="可选：补充一句额外要求…" disabled />'));
  assert.ok(html.includes('class="clarify-opt is-selected" data-clarify-q="q1" data-clarify-opt="a" aria-pressed="true" disabled>'));
});

test("默认参数与空题目列表可正常渲染", () => {
  const html = renderClarifyCardHtml([]);
  assert.ok(html.includes('class="clarify-list"></div>'));
  assert.ok(html.includes('type="text" value="" placeholder'));
  assert.ok(html.includes('type="button" disabled>✨'));
  assert.ok(!html.includes("undefined"));
});

test("renderClarifyCardHtml 对所有动态文本做 XSS 转义", () => {
  const hostile = [
    {
      id: `q"><script>alert(1)</script>`,
      question: `<img src=x onerror=alert('q')>`,
      multiSelect: false,
      options: [{ id: `a" onclick="alert(2)`, label: `<b>选项</b> & "co" 'de'` }],
    },
  ];
  const html = renderClarifyCardHtml(hostile, { [hostile[0].id]: [hostile[0].options[0].id] }, {
    extraNote: `"><script>alert(3)</script>`,
  });

  assert.ok(!html.includes("<script>"));
  assert.ok(!html.includes("<img"));
  assert.ok(!html.includes("<b>选项"));
  assert.ok(!html.includes(`onclick="alert(2)"`));
  assert.ok(
    html.includes(
      `data-clarify-q="q&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;" data-clarify-opt="a&quot; onclick=&quot;alert(2)"`,
    ),
  );
  assert.ok(html.includes('&lt;img src=x onerror=alert(&#39;q&#39;)&gt;'));
  assert.ok(html.includes("&lt;b&gt;选项&lt;/b&gt; &amp; &quot;co&quot; &#39;de&#39;"));
  assert.ok(html.includes(`value="&quot;&gt;&lt;script&gt;alert(3)&lt;/script&gt;"`));
});
