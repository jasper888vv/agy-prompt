import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PROVIDERS,
  getDefaultProviderId,
  parseAgyOutput,
  parseCodebuddyOutput,
  resolveProviderAndModel,
  serializeProviders,
} from "../src/lib/providers.mjs";
import { startLocalWebServer } from "../src/lib/web-host.mjs";

test("PROVIDERS 包含 agy、wb、dsh、acpx 四引擎且各自具备默认模型", () => {
  const ids = PROVIDERS.map((p) => p.id);
  assert.deepEqual(ids, ["agy", "wb", "dsh", "acpx"]);
  for (const p of PROVIDERS) {
    assert.ok(p.models.length >= 1, `引擎 ${p.id} 缺少模型列表`);
  }
});

test("getDefaultProviderId 按 agy -> wb -> acpx -> dsh 顺序自动回退", () => {
  assert.equal(getDefaultProviderId({ agy: false, wb: true, acpx: false, dsh: false }), "wb");
  assert.equal(getDefaultProviderId({ agy: false, wb: false, acpx: true, dsh: false }), "acpx");
  assert.equal(getDefaultProviderId({ agy: false, wb: false, acpx: false, dsh: true }), "dsh");
  assert.equal(getDefaultProviderId({ agy: true, wb: true, acpx: true, dsh: true }), "agy");
});

test("resolveProviderAndModel 支持 acpx 预设与安全自定义 Agent，拒绝非法字符", () => {
  const r1 = resolveProviderAndModel("wb", "glm-5.4");
  assert.equal(r1.provider.id, "wb");
  assert.equal(r1.model.id, "glm-5.4");

  const r2 = resolveProviderAndModel("wb", "gemini-4-hydrogen-high");
  assert.equal(r2.provider.id, "wb");
  assert.equal(r2.model.id, "hy4flash-free");

  const r3 = resolveProviderAndModel("unknown", "nope", "wb");
  assert.equal(r3.provider.id, "wb");
  assert.equal(r3.model.id, "hy4flash-free");

  const r4 = resolveProviderAndModel("acpx", "claude");
  assert.equal(r4.provider.id, "acpx");
  assert.equal(r4.model.id, "claude");

  const r5 = resolveProviderAndModel("acpx", "my-custom-agent");
  assert.equal(r5.provider.id, "acpx");
  assert.equal(r5.model.id, "my-custom-agent");

  const r6 = resolveProviderAndModel("acpx", "bad;whoami");
  assert.equal(r6.provider.id, "acpx");
  assert.equal(r6.model.id, "claude");
});

test("serializeProviders 输出包含可用状态与模型列表", () => {
  const list = serializeProviders({ agy: true, wb: true, dsh: false });
  assert.equal(list.find((p) => p.id === "wb").available, true);
  assert.equal(list.find((p) => p.id === "dsh").available, false);
});

test("parseAgyOutput 支持标准 JSON、混合日志与错误状态", () => {
  const ok = parseAgyOutput(
    JSON.stringify({ status: "SUCCESS", response: "hello", duration_seconds: 2.34, conversation_id: "c1" }),
    3,
  );
  assert.equal(ok.response, "hello");
  assert.equal(ok.durationSeconds, 2.3);
  assert.equal(ok.conversationId, "c1");

  const noisy = parseAgyOutput('log line\n{"status":"SUCCESS","response":"clean"}', 1.5);
  assert.equal(noisy.response, "clean");
  assert.equal(noisy.durationSeconds, 1.5);

  assert.throws(() => parseAgyOutput('{"status":"ERROR","error":"boom"}'), /boom/);
});

test("parseCodebuddyOutput 解析事件数组 result、assistant 兜底与报错", () => {
  const arr = [
    { type: "message", role: "user", content: [{ text: "hi" }] },
    { type: "message", role: "assistant", content: [{ type: "output_text", text: "中间结果" }] },
    { type: "result", subtype: "success", is_error: false, result: "最终优化结果", duration_ms: 4210 },
  ];
  const parsed = parseCodebuddyOutput(JSON.stringify(arr), 5);
  assert.equal(parsed.response, "最终优化结果");
  assert.equal(parsed.durationSeconds, 4.2);

  const fallbackMsg = [
    { type: "message", role: "assistant", content: [{ type: "output_text", text: "来自 assistant" }] },
  ];
  assert.equal(parseCodebuddyOutput(JSON.stringify(fallbackMsg), 2).response, "来自 assistant");

  assert.throws(
    () => parseCodebuddyOutput(JSON.stringify([{ type: "result", is_error: true, result: "quota exceeded" }])),
    /quota exceeded/,
  );
});

test("startLocalWebServer 正确提供首页、健康检查、工具调用并拦截非法跨源", async () => {
  const started = await startLocalWebServer({
    port: 0,
    version: "1.4.0",
    readAppHtml: () => "<!doctype html><title>Test</title>",
    dispatchTool: async (name, args) => ({
      content: [{ type: "text", text: `${name}:${args.ping || ""}` }],
      structuredContent: { ok: true, name, args },
    }),
  });

  try {
    const htmlRes = await fetch(`${started.url}/`);
    assert.equal(htmlRes.status, 200);
    assert.ok((await htmlRes.text()).includes("<title>Test</title>"));

    const healthRes = await fetch(`${started.url}/health`);
    assert.equal(healthRes.status, 200);
    assert.deepEqual(await healthRes.json(), { ok: true, mode: "web", version: "1.4.0" });

    const toolRes = await fetch(`${started.url}/api/tool`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: started.url,
      },
      body: JSON.stringify({ name: "app_get_state", arguments: { ping: "pong" } }),
    });
    assert.equal(toolRes.status, 200);
    const body = await toolRes.json();
    assert.equal(body.structuredContent.ok, true);
    assert.equal(body.content[0].text, "app_get_state:pong");

    const blockedRes = await fetch(`${started.url}/api/tool`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil.example.com",
      },
      body: JSON.stringify({ name: "app_get_state", arguments: {} }),
    });
    assert.equal(blockedRes.status, 403);
  } finally {
    await new Promise((resolve) => started.server.close(resolve));
  }
});
