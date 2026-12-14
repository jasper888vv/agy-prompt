import test from "node:test";
import assert from "node:assert/strict";

import { escapeHtml } from "../src/ui/diff.js";
import {
  FOUR_SENTENCE_UI_FIELDS,
  getFourSentenceFillStats,
  renderFourSentencePanelHtml,
} from "../src/ui/four-sentence-panel.js";

const KEYS = ["audiencePain", "coreFlow", "exclusions", "acceptance"];
const LABELS = [
  "给谁用 & 解决啥痛点",
  "核心流程不超过 3 步",
  "明确不要什么",
  "怎么算做好了",
];

const EMPTY_STATS = {
  filledCount: 0,
  totalCount: 4,
  missingLabels: LABELS,
  hasAny: false,
};

// 取出所有表单控件（textarea / input / button）的起始标签
function controlTags(html) {
  return html.match(/<(?:textarea|input|button)\b[^>]*>/g) || [];
}

function buttonTag(html, id) {
  const match = html.match(new RegExp(`<button id="${id}"[^>]*>`));
  assert.ok(match, `缺少按钮 ${id}`);
  return match[0];
}

// ---------- FOUR_SENTENCE_UI_FIELDS ----------

test("FOUR_SENTENCE_UI_FIELDS 的键名、序号、标签与任务书契约一致", () => {
  assert.deepEqual(
    FOUR_SENTENCE_UI_FIELDS.map((f) => [f.key, f.index, f.label]),
    [
      ["audiencePain", 1, "给谁用 & 解决啥痛点"],
      ["coreFlow", 2, "核心流程不超过 3 步"],
      ["exclusions", 3, "明确不要什么"],
      ["acceptance", 4, "怎么算做好了"],
    ],
  );
  for (const field of FOUR_SENTENCE_UI_FIELDS) {
    assert.ok(field.placeholder.startsWith("例："), `${field.key} 的 placeholder 应为示例`);
    assert.ok(field.helper.length > 0, `${field.key} 缺少 helper`);
  }
});

// ---------- getFourSentenceFillStats ----------

test("getFourSentenceFillStats：全空时 0/4 且缺项为全部标签", () => {
  assert.deepEqual(getFourSentenceFillStats({}), EMPTY_STATS);
  assert.deepEqual(getFourSentenceFillStats({ audiencePain: "", coreFlow: "", exclusions: "", acceptance: "" }), EMPTY_STATS);
  assert.deepEqual(getFourSentenceFillStats(Object.fromEntries(KEYS.map((k) => [k, null]))), EMPTY_STATS);
});

test("getFourSentenceFillStats：缺字段或非法入参按未填处理", () => {
  for (const input of [undefined, null, "随便一段文字", 42, [], 0, false]) {
    assert.deepEqual(getFourSentenceFillStats(input), EMPTY_STATS, `入参 ${String(input)} 应按全空处理`);
  }
  assert.deepEqual(getFourSentenceFillStats({ unknownKey: "有内容", antiPitfall: true }), EMPTY_STATS);
});

test("getFourSentenceFillStats：部分填写时按字段顺序列出未填标签", () => {
  assert.deepEqual(getFourSentenceFillStats({ audiencePain: "自己用", acceptance: "刷新不丢" }), {
    filledCount: 2,
    totalCount: 4,
    missingLabels: [LABELS[1], LABELS[2]],
    hasAny: true,
  });
  assert.deepEqual(getFourSentenceFillStats({ coreFlow: "  打开即输入  " }), {
    filledCount: 1,
    totalCount: 4,
    missingLabels: [LABELS[0], LABELS[2], LABELS[3]],
    hasAny: true,
  });
});

test("getFourSentenceFillStats：全填时 4/4 且无缺项", () => {
  const stats = getFourSentenceFillStats({
    audiencePain: "a",
    coreFlow: "b",
    exclusions: "c",
    acceptance: "d",
  });
  assert.deepEqual(stats, { filledCount: 4, totalCount: 4, missingLabels: [], hasAny: true });
});

test("getFourSentenceFillStats：纯空格（含制表符、换行）不算已填", () => {
  assert.deepEqual(getFourSentenceFillStats({ audiencePain: "   ", coreFlow: "\t\n", exclusions: " \r\n " }), EMPTY_STATS);
  const stats = getFourSentenceFillStats({ audiencePain: " ", coreFlow: "\n\t", exclusions: " 有内容 " });
  assert.equal(stats.filledCount, 1);
  assert.deepEqual(stats.missingLabels, [LABELS[0], LABELS[1], LABELS[3]]);
});

test("getFourSentenceFillStats：纯函数，不修改入参", () => {
  const rawState = { audiencePain: "  原文  ", coreFlow: "" };
  const snapshot = structuredClone(rawState);
  getFourSentenceFillStats(rawState);
  assert.deepEqual(rawState, snapshot);
});

test("getFourSentenceFillStats：totalCount 与字段元数据数量一致", () => {
  assert.equal(getFourSentenceFillStats({}).totalCount, FOUR_SENTENCE_UI_FIELDS.length);
  assert.equal(getFourSentenceFillStats({}).totalCount, 4);
});

// ---------- renderFourSentencePanelHtml ----------

test("renderFourSentencePanelHtml：渲染外层容器、顶栏与全部控件 id", () => {
  const html = renderFourSentencePanelHtml({});
  assert.ok(html.startsWith('<div class="four-sentence-panel">'));
  assert.ok(html.endsWith("</div>"));
  assert.ok(html.includes('<div class="card-header"><span class="card-title">1. 用 4 句大白话写清需求</span>'));
  assert.ok(html.includes('<span id="fsFilledCount" class="hint-text">已填 0/4 项</span>'));

  for (const id of ["chkAntiPitfall", "btnFsOptimize", "btnFsFillExample", "btnFsClear", "fsStatusHint"]) {
    assert.ok(html.includes(`id="${id}"`), `缺少 #${id}`);
  }
  assert.ok(html.includes('<div class="actions-row"><div class="btn-group">'));
  assert.ok(html.includes('<span id="fsStatusHint" class="hint-text">'));
  assert.ok(!html.includes("undefined"));
  assert.ok(!html.includes("null"));
});

test("renderFourSentencePanelHtml：按顺序渲染 4 个 data-fs-field 及其标签、说明", () => {
  const html = renderFourSentencePanelHtml({});

  assert.equal((html.match(/class="fs-field"/g) || []).length, 4);
  for (const key of KEYS) {
    assert.ok(html.includes(`data-fs-field="${key}"`), `缺少 data-fs-field="${key}"`);
  }
  const positions = KEYS.map((key) => html.indexOf(`data-fs-field="${key}"`));
  assert.deepEqual([...positions].sort((a, b) => a - b), positions, "字段应按序号顺序排列");

  FOUR_SENTENCE_UI_FIELDS.forEach((field, i) => {
    assert.ok(positions[i] >= 0, `缺少 ${field.key}`);
    assert.ok(
      html.includes(
        `<label class="fs-label" for="fsField_${field.key}"><span class="fs-num">${field.index}</span><span class="fs-label-text">${escapeHtml(field.label)}</span></label>`,
      ),
      `${field.key} 的标签结构不符`,
    );
    assert.ok(html.includes(`rows="2" placeholder="${escapeHtml(field.placeholder)}"`), `${field.key} 的 placeholder 不符`);
    assert.ok(html.includes(`<div class="fs-helper">${escapeHtml(field.helper)}</div>`), `${field.key} 的 helper 不符`);
  });
});

test("renderFourSentencePanelHtml：单个字段的完整结构快照", () => {
  const html = renderFourSentencePanelHtml({ coreFlow: "打开 → 输入 → 保存" });
  assert.ok(
    html.includes(
      '<div class="fs-field">' +
        '<label class="fs-label" for="fsField_coreFlow"><span class="fs-num">2</span><span class="fs-label-text">核心流程不超过 3 步</span></label>' +
        '<textarea id="fsField_coreFlow" class="fs-textarea" data-fs-field="coreFlow" rows="2" placeholder="例：打开直接输金额、选分类、点保存 → 首页看本月总额和明细">打开 → 输入 → 保存</textarea>' +
        '<div class="fs-helper">从打开到拿到结果，最多 3 步——步骤一多，AI 就会自己加戏。</div>' +
        "</div>",
    ),
  );
  assert.equal((html.match(/class="fs-textarea"/g) || []).length, 4);
  assert.equal((html.match(/class="fs-label"/g) || []).length, 4);
  assert.equal((html.match(/class="fs-helper"/g) || []).length, 4);
});

test("renderFourSentencePanelHtml：全空时优化与清空按钮为 disabled，填入示例可用", () => {
  const html = renderFourSentencePanelHtml({});

  assert.equal(buttonTag(html, "btnFsOptimize"), '<button id="btnFsOptimize" class="btn btn-primary" type="button" disabled>');
  assert.equal(buttonTag(html, "btnFsFillExample"), '<button id="btnFsFillExample" class="btn" type="button">');
  assert.equal(buttonTag(html, "btnFsClear"), '<button id="btnFsClear" class="btn btn-ghost" type="button" disabled>');
  assert.ok(html.includes("✨ 优化提示词</button>"));
  assert.ok(html.includes(">填入示例</button>"));
  assert.ok(html.includes(">清空</button>"));

  // 输入框与勾选框均可用
  for (const tag of controlTags(html).filter((t) => /^<(textarea|input)/.test(t))) {
    assert.ok(!tag.includes(" disabled"), `${tag} 不应禁用`);
  }
  assert.equal(controlTags(html).filter((t) => t.includes(" disabled")).length, 2);
});

test("renderFourSentencePanelHtml：仅纯空格时仍视为未填", () => {
  const html = renderFourSentencePanelHtml({ audiencePain: "   ", coreFlow: "\n\t" });
  assert.equal(buttonTag(html, "btnFsOptimize").includes(" disabled"), true);
  assert.equal(buttonTag(html, "btnFsClear").includes(" disabled"), true);
  assert.ok(html.includes("已填 0/4 项"));
});

test("renderFourSentencePanelHtml：填写任意 1 项后解锁优化与清空", () => {
  for (const key of KEYS) {
    const html = renderFourSentencePanelHtml({ [key]: " 有内容 " });
    assert.equal(buttonTag(html, "btnFsOptimize"), '<button id="btnFsOptimize" class="btn btn-primary" type="button">');
    assert.equal(buttonTag(html, "btnFsClear"), '<button id="btnFsClear" class="btn btn-ghost" type="button">');
    assert.ok(html.includes("已填 1/4 项"), `${key} 应计入已填`);
  }
});

test("renderFourSentencePanelHtml：已填计数随填写项变化", () => {
  const two = renderFourSentencePanelHtml({ audiencePain: "a", exclusions: "c" });
  assert.ok(two.includes('<span id="fsFilledCount" class="hint-text">已填 2/4 项</span>'));
  const all = renderFourSentencePanelHtml({ audiencePain: "a", coreFlow: "b", exclusions: "c", acceptance: "d" });
  assert.ok(all.includes('<span id="fsFilledCount" class="hint-text">已填 4/4 项</span>'));
});

test("renderFourSentencePanelHtml：底部状态提示按已填数量切换", () => {
  const hint = (html) => html.match(/<span id="fsStatusHint" class="hint-text">([^<]*)<\/span>/)[1];

  assert.equal(hint(renderFourSentencePanelHtml({})), "填满任意 1 项即实时预览");
  assert.equal(hint(renderFourSentencePanelHtml({ audiencePain: " " })), "填满任意 1 项即实时预览");
  assert.equal(hint(renderFourSentencePanelHtml({ audiencePain: "a" })), "已实时生成（未填项自动略过，零占位符）");
  assert.equal(
    hint(renderFourSentencePanelHtml({ audiencePain: "a", coreFlow: "b", exclusions: "c" })),
    "已实时生成（未填项自动略过，零占位符）",
  );
  assert.equal(
    hint(renderFourSentencePanelHtml({ audiencePain: "a", coreFlow: "b", exclusions: "c", acceptance: "d" })),
    "4 项已齐，可直接发送或继续 AI 润色",
  );
});

test("renderFourSentencePanelHtml：防翻车勾选区默认未勾选", () => {
  const html = renderFourSentencePanelHtml({ audiencePain: "a" });
  assert.ok(
    html.includes(
      '<label class="fs-pitfall-toggle" title="勾选后将在末尾附加：先别写代码，你当产品经理，针对我这个想法向我提 5 个最关键的问题，等我答完我们确认方案后再动手。">' +
        '<input id="chkAntiPitfall" type="checkbox" />' +
        '<span class="fs-pitfall-text"><strong>附加懒人防翻车</strong>（先别写代码，先提 5 个关键问题确认方案再动手）</span>' +
        "</label>",
    ),
  );
  assert.ok(!html.includes("is-checked"));
  assert.ok(!html.includes(" checked"));
});

test("renderFourSentencePanelHtml：antiPitfall 为 true 时带 checked 与 is-checked", () => {
  const html = renderFourSentencePanelHtml({ audiencePain: "a", antiPitfall: true });
  assert.ok(html.includes('<label class="fs-pitfall-toggle is-checked" title="'));
  assert.ok(html.includes('<input id="chkAntiPitfall" type="checkbox" checked />'));
  assert.equal((html.match(/is-checked/g) || []).length, 1);
  assert.equal((html.match(/ checked/g) || []).length, 1);
});

test("renderFourSentencePanelHtml：antiPitfall 为 false / 缺省时保持未勾选", () => {
  for (const antiPitfall of [false, undefined, null]) {
    const html = renderFourSentencePanelHtml({ audiencePain: "a", antiPitfall });
    assert.ok(html.includes('<label class="fs-pitfall-toggle" title="'));
    assert.ok(html.includes('<input id="chkAntiPitfall" type="checkbox" />'));
  }
});

test("renderFourSentencePanelHtml：busy 时全部输入与按钮均为 disabled", () => {
  const html = renderFourSentencePanelHtml(
    { audiencePain: "a", coreFlow: "b", exclusions: "c", acceptance: "d", antiPitfall: true },
    { busy: true },
  );

  const tags = controlTags(html);
  assert.equal(tags.filter((t) => t.startsWith("<textarea")).length, 4);
  assert.equal(tags.filter((t) => t.startsWith("<input")).length, 1);
  assert.equal(tags.filter((t) => t.startsWith("<button")).length, 3);
  assert.equal(tags.length, 8);
  for (const tag of tags) {
    assert.ok(tag.includes(" disabled"), `${tag} 在 busy 时应为 disabled`);
  }

  // busy 优先于「有内容」：即使 4 项填满，优化与清空仍禁用
  assert.equal(buttonTag(html, "btnFsOptimize"), '<button id="btnFsOptimize" class="btn btn-primary" type="button" disabled>');
  assert.equal(buttonTag(html, "btnFsFillExample"), '<button id="btnFsFillExample" class="btn" type="button" disabled>');
  assert.equal(buttonTag(html, "btnFsClear"), '<button id="btnFsClear" class="btn btn-ghost" type="button" disabled>');
  assert.ok(html.includes('<input id="chkAntiPitfall" type="checkbox" checked disabled />'));
  assert.equal((html.match(/ disabled/g) || []).length, 8);
});

test("renderFourSentencePanelHtml：busy 显式为 false 时不禁用", () => {
  const html = renderFourSentencePanelHtml({ audiencePain: "a" }, { busy: false });
  assert.equal(controlTags(html).filter((t) => t.includes(" disabled")).length, 0);
});

test("renderFourSentencePanelHtml：默认入参与空入参可正常渲染", () => {
  const noArgs = renderFourSentencePanelHtml();
  assert.ok(noArgs.includes("已填 0/4 项"));
  assert.equal(buttonTag(noArgs, "btnFsOptimize").includes(" disabled"), true);
  assert.equal(renderFourSentencePanelHtml({}), noArgs);
  assert.equal(renderFourSentencePanelHtml(null), noArgs);
  assert.equal(renderFourSentencePanelHtml(undefined, undefined), noArgs);
  assert.equal(renderFourSentencePanelHtml({}, {}), noArgs);
});

test("renderFourSentencePanelHtml：纯函数，不修改入参", () => {
  const rawState = { audiencePain: "  原文  ", antiPitfall: true };
  const snapshot = structuredClone(rawState);
  renderFourSentencePanelHtml(rawState, { busy: true });
  assert.deepEqual(rawState, snapshot);
});

test("renderFourSentencePanelHtml：对含 <script>、双引号、& 的用户文本做 XSS 转义", () => {
  const payloads = {
    audiencePain: `<script>alert("x")</script>`,
    coreFlow: `"><img src=x onerror=alert(1)>`,
    exclusions: `</textarea><script>alert(2)</script>`,
    acceptance: `a & b "c" 'd' <e> &amp;`,
  };
  const html = renderFourSentencePanelHtml(payloads);

  assert.ok(!html.includes("<script>"));
  assert.ok(!html.includes("</script>"));
  assert.ok(!html.includes("<img"));
  assert.ok(!html.includes("</textarea><script"));
  assert.ok(!html.includes("</textarea><img"));
  assert.ok(!html.includes('onerror=alert(1)>'));

  assert.ok(html.includes(`data-fs-field="audiencePain" rows="2" placeholder="例：给我自己手机上用，3 秒记一笔日常开销">&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;</textarea>`));
  assert.ok(html.includes(`data-fs-field="coreFlow" rows="2" placeholder="例：打开直接输金额、选分类、点保存 → 首页看本月总额和明细">&quot;&gt;&lt;img src=x onerror=alert(1)&gt;</textarea>`));
  assert.ok(html.includes(`data-fs-field="exclusions" rows="2" placeholder="例：不要登录注册、不要复杂图表、不要花哨动画">&lt;/textarea&gt;&lt;script&gt;alert(2)&lt;/script&gt;</textarea>`));
  assert.ok(html.includes(`data-fs-field="acceptance" rows="2" placeholder="例：刷新页面数据不能丢；手机竖屏下按钮不重叠">a &amp; b &quot;c&quot; &#39;d&#39; &lt;e&gt; &amp;amp;</textarea>`));

  // 每个输入框的值都只能出现在转义后的 textarea 内：结构中恰好 4 个 textarea 闭合标签
  assert.equal((html.match(/<textarea\b/g) || []).length, 4);
  assert.equal((html.match(/<\/textarea>/g) || []).length, 4);
});

test("renderFourSentencePanelHtml：注入文本无法伪造出额外的控件或属性", () => {
  const html = renderFourSentencePanelHtml({
    audiencePain: `" disabled><button id="btnFsEvil" onclick="alert(1)">x</button>`,
    antiPitfall: false,
  });
  assert.equal((html.match(/<button\b/g) || []).length, 3);
  assert.ok(!html.includes('id="btnFsEvil"'));
  assert.ok(!html.includes('onclick="alert(1)"'));
  assert.ok(html.includes("&quot; disabled&gt;&lt;button id=&quot;btnFsEvil&quot; onclick=&quot;alert(1)&quot;&gt;x&lt;/button&gt;</textarea>"));
  // 注入的 " disabled" 被转义，不会让该输入框真的被禁用
  const tags = controlTags(html);
  assert.equal(tags.filter((t) => t.startsWith("<textarea")).length, 4);
  for (const tag of tags.filter((t) => t.startsWith("<textarea"))) {
    assert.ok(!tag.includes(" disabled"), `${tag} 不应被注入内容禁用`);
  }
});

test("renderFourSentencePanelHtml：非字符串入参不会渲染出 undefined / null", () => {
  const html = renderFourSentencePanelHtml({ audiencePain: null, coreFlow: undefined, exclusions: 123, acceptance: true });
  assert.ok(html.includes('data-fs-field="exclusions" rows="2" placeholder="例：不要登录注册、不要复杂图表、不要花哨动画">123</textarea>'));
  assert.ok(html.includes('data-fs-field="acceptance" rows="2" placeholder="例：刷新页面数据不能丢；手机竖屏下按钮不重叠">true</textarea>'));
  assert.ok(!html.includes("undefined"));
  assert.ok(!html.includes("null"));
  assert.equal(getFourSentenceFillStats({ exclusions: 123, acceptance: true }).filledCount, 2);
});
