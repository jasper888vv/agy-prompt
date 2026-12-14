import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export const PROVIDERS = [
  {
    id: "agy",
    label: "Antigravity (agy)",
    shortLabel: "agy",
    models: [
      { id: "gemini-4-hydrogen-high", label: "Gemini 4 Hydrogen (High)", hint: "均衡高质 · 推荐" },
      { id: "gemini-4-hydrogen-medium", label: "Gemini 4 Hydrogen (Medium)", hint: "更快响应" },
      { id: "gemini-4-hydrogen-low", label: "Gemini 4 Hydrogen (Low)", hint: "极速轻量" },
      { id: "gemini-4-neon-high", label: "Gemini 4 Neon (High)", hint: "深度推理" },
    ],
  },
  {
    id: "wb",
    label: "WorkBuddy (wb)",
    shortLabel: "wb",
    models: [
      { id: "hy4flash-free", label: "Hy4 Flash (Free)", hint: "免费默认 · 推荐" },
      { id: "glm-5.4", label: "GLM 5.4", hint: "均衡高质" },
      { id: "deepseek-v4.1-flash", label: "DeepSeek V4.1 Flash", hint: "极速轻量" },
      { id: "deepseek-v4-pro", label: "DeepSeek V4 Pro", hint: "深度推理" },
      { id: "kimi-k3.1-pro", label: "Kimi K3.1 Pro", hint: "长文表达" },
      { id: "minimax-m4", label: "MiniMax M4", hint: "综合稳健" },
    ],
  },
  {
    id: "dsh",
    label: "DeepSeek Harness (dsh)",
    shortLabel: "dsh",
    models: [
      { id: "default", label: "DSH Default", hint: "使用本机 dsh 默认配置" },
    ],
  },
  {
    id: "acpx",
    label: "ACPX Universal (Any Agent)",
    shortLabel: "acpx",
    models: [
      { id: "claude", label: "Claude Code", hint: "经由 acpx 调用" },
      { id: "codex", label: "OpenAI Codex", hint: "经由 acpx 调用" },
      { id: "gemini", label: "Gemini CLI", hint: "经由 acpx 调用" },
      { id: "cursor", label: "Cursor Agent", hint: "经由 acpx 调用" },
      { id: "copilot", label: "GitHub Copilot", hint: "经由 acpx 调用" },
      { id: "qwen", label: "Qwen Code", hint: "经由 acpx 调用" },
      { id: "kimi", label: "Kimi CLI", hint: "经由 acpx 调用" },
      { id: "opencode", label: "OpenCode", hint: "经由 acpx 调用" },
      { id: "trae", label: "Trae CLI", hint: "经由 acpx 调用" },
      { id: "goose", label: "Goose", hint: "经由 acpx 调用" },
      { id: "devin", label: "Devin", hint: "经由 acpx 调用" },
      { id: "wb", label: "WorkBuddy (wb)", hint: "经由 acpx 调用" },
      { id: "deepseek-harness", label: "DeepSeek Harness", hint: "经由 acpx 调用" },
    ],
  },
];

function findInPath(names) {
  const pathEnv = process.env.PATH || "";
  const dirs = pathEnv.split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    for (const name of names) {
      const full = path.join(dir, name);
      try {
        if (fs.existsSync(full) && fs.statSync(full).isFile()) {
          return full;
        }
      } catch {
        // 忽略无权限目录
      }
    }
  }
  return null;
}

export function resolveAgyBin() {
  const candidates = [
    process.env.AGY_BIN,
    path.join(os.homedir(), "AppData", "Local", "agy", "bin", "agy.EXE"),
    path.join(os.homedir(), "AppData", "Local", "agy", "bin", "agy.exe"),
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return findInPath(process.platform === "win32" ? ["agy.exe", "agy.EXE", "agy.cmd"] : ["agy"]);
}

export function resolveCodebuddyBin() {
  if (process.env.CODEBUDDY_BIN && fs.existsSync(process.env.CODEBUDDY_BIN)) {
    return process.env.CODEBUDDY_BIN;
  }
  const names =
    process.platform === "win32"
      ? ["codebuddy.cmd", "codebuddy.exe", "codebuddy-code.cmd"]
      : ["codebuddy", "codebuddy-code"];
  return findInPath(names);
}

export function resolveAcpxBin() {
  if (process.env.ACPX_BIN && fs.existsSync(process.env.ACPX_BIN)) {
    return process.env.ACPX_BIN;
  }
  const names = process.platform === "win32" ? ["acpx.cmd", "acpx.exe"] : ["acpx"];
  return findInPath(names);
}

export function resolveDshBin() {
  if (process.env.DSH_BIN && fs.existsSync(process.env.DSH_BIN)) {
    return process.env.DSH_BIN;
  }
  const names = process.platform === "win32" ? ["dsh.exe", "dsh.cmd"] : ["dsh"];
  return findInPath(names);
}

export function detectProviderAvailability() {
  const hasAcpx = Boolean(resolveAcpxBin());
  return {
    agy: Boolean(resolveAgyBin()),
    wb: Boolean(resolveCodebuddyBin()),
    dsh: Boolean(resolveDshBin() && hasAcpx),
    acpx: hasAcpx,
  };
}

export function getProviderById(providerId) {
  return PROVIDERS.find((p) => p.id === providerId) || PROVIDERS[0];
}

export function getDefaultProviderId(availability = detectProviderAvailability()) {
  if (availability.agy) return "agy";
  if (availability.wb) return "wb";
  if (availability.acpx) return "acpx";
  if (availability.dsh) return "dsh";
  return "agy";
}

const SAFE_ACPX_AGENT_RE = /^[a-z0-9][a-z0-9._-]{0,40}$/i;

export function resolveProviderAndModel(providerId, modelId, fallbackProviderId = "agy") {
  const provider =
    PROVIDERS.find((p) => p.id === providerId) ||
    PROVIDERS.find((p) => p.id === fallbackProviderId) ||
    PROVIDERS[0];
  let model = provider.models.find((m) => m.id === modelId);
  if (!model && provider.id === "acpx" && typeof modelId === "string" && SAFE_ACPX_AGENT_RE.test(modelId.trim())) {
    const customId = modelId.trim();
    model = { id: customId, label: customId, hint: "自定义 ACP Agent" };
  }
  if (!model) model = provider.models[0];
  return { provider, model };
}

export function serializeProviders(availability = detectProviderAvailability()) {
  return PROVIDERS.map((p) => ({
    id: p.id,
    label: p.label,
    shortLabel: p.shortLabel,
    available: Boolean(availability[p.id]),
    models: p.models.map((m) => ({ id: m.id, label: m.label, hint: m.hint })),
  }));
}

export function parseAgyOutput(rawStdout, wallSec = 0) {
  const rawOut = String(rawStdout || "").trim();
  let parsed;
  try {
    parsed = JSON.parse(rawOut);
  } catch {
    const lastLine = rawOut.split(/\r?\n/).reverse().find((l) => l.trim().startsWith("{"));
    if (!lastLine) {
      throw new Error(`Antigravity 返回非 JSON 输出：${rawOut.slice(0, 240)}`);
    }
    parsed = JSON.parse(lastLine);
  }

  if (parsed.status && parsed.status !== "SUCCESS") {
    throw new Error(parsed.error || `Antigravity 返回异常状态：${parsed.status}`);
  }

  const modelSec = parsed.duration_seconds
    ? Number(Number(parsed.duration_seconds).toFixed(1))
    : wallSec;

  return {
    response: String(parsed.response || ""),
    conversationId: parsed.conversation_id || null,
    durationSeconds: modelSec,
    usage: parsed.usage || null,
  };
}

export function parseCodebuddyOutput(rawStdout, wallSec = 0) {
  const rawOut = String(rawStdout || "").trim();
  if (!rawOut) {
    throw new Error("WorkBuddy (codebuddy) 未返回任何输出");
  }

  let parsed = null;
  try {
    parsed = JSON.parse(rawOut);
  } catch {
    const arrStart = rawOut.indexOf("[");
    const arrEnd = rawOut.lastIndexOf("]");
    if (arrStart !== -1 && arrEnd > arrStart) {
      try {
        parsed = JSON.parse(rawOut.slice(arrStart, arrEnd + 1));
      } catch {
        // 继续尝试单对象提取
      }
    }
    if (!parsed) {
      const lastObj = rawOut.split(/\r?\n/).reverse().find((l) => l.trim().startsWith("{"));
      if (lastObj) {
        try {
          parsed = JSON.parse(lastObj);
        } catch {
          // 回退纯文本
        }
      }
    }
  }

  if (Array.isArray(parsed)) {
    const resultEvent = [...parsed].reverse().find((item) => item && item.type === "result");
    if (resultEvent) {
      if (resultEvent.is_error) {
        throw new Error(resultEvent.result || "WorkBuddy 返回错误状态");
      }
      const durSec =
        typeof resultEvent.duration_ms === "number"
          ? Number((resultEvent.duration_ms / 1000).toFixed(1))
          : wallSec;
      return {
        response: String(resultEvent.result || ""),
        durationSeconds: durSec,
        usage: resultEvent.usage || null,
      };
    }

    const assistantMsg = [...parsed]
      .reverse()
      .find((item) => item && item.type === "message" && item.role === "assistant");
    if (assistantMsg && Array.isArray(assistantMsg.content)) {
      const text = assistantMsg.content
        .map((c) => (typeof c?.text === "string" ? c.text : ""))
        .filter(Boolean)
        .join("\n")
        .trim();
      if (text) {
        return { response: text, durationSeconds: wallSec, usage: null };
      }
    }
  } else if (parsed && typeof parsed === "object") {
    if (parsed.is_error) {
      throw new Error(parsed.result || parsed.error || "WorkBuddy 返回错误状态");
    }
    const text = String(parsed.result ?? parsed.response ?? "");
    const durSec =
      typeof parsed.duration_ms === "number"
        ? Number((parsed.duration_ms / 1000).toFixed(1))
        : wallSec;
    return { response: text, durationSeconds: durSec, usage: parsed.usage || null };
  }

  return { response: rawOut, durationSeconds: wallSec, usage: null };
}

function runWithStdin(binPath, args, { cwd, stdinText, timeoutMs = 120000, env = {} }) {
  return new Promise((resolve, reject) => {
    const isWindowsCmd = process.platform === "win32" && /\.(cmd|bat)$/i.test(binPath);
    const command = isWindowsCmd ? process.env.ComSpec || "cmd.exe" : binPath;
    const finalArgs = isWindowsCmd ? ["/d", "/s", "/c", binPath, ...args] : args;

    const child = spawn(command, finalArgs, {
      cwd,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, ...env },
    });

    let stdout = "";
    let stderr = "";
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill();
      } catch {
        // ignore
      }
      reject(new Error(`模型调用超时（>${Math.round(timeoutMs / 1000)}s）`));
    }, timeoutMs);

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });

    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });

    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code !== 0) {
        const detail = (stderr || stdout).trim().slice(0, 320);
        reject(new Error(detail || `CLI 进程异常退出（code=${code}）`));
        return;
      }
      resolve({ stdout, stderr });
    });

    child.stdin.end(stdinText, "utf8");
  });
}

export async function invokeProviderModel({ providerId, modelId, promptText, workDir }) {
  fs.mkdirSync(workDir, { recursive: true });
  const startedAt = Date.now();
  const { provider, model } = resolveProviderAndModel(providerId, modelId);

  if (provider.id === "agy") {
    const agyBin = resolveAgyBin();
    if (!agyBin) {
      throw new Error("未检测到 Antigravity CLI (agy)。如在 WorkBuddy 环境使用，请切换顶部引擎为 WorkBuddy (wb)。");
    }
    const args = [
      "--model",
      model.id,
      "--disable-slash-commands",
      "--output-format",
      "json",
      `--print=${promptText}`,
    ];
    const { stdout } = await execFileAsync(agyBin, args, {
      cwd: workDir,
      timeout: 90000,
      maxBuffer: 4 * 1024 * 1024,
      windowsHide: true,
      encoding: "utf8",
    });
    const wallSec = Number(((Date.now() - startedAt) / 1000).toFixed(1));
    const parsed = parseAgyOutput(stdout, wallSec);
    if (parsed.conversationId) {
      execFileAsync(agyBin, ["conversations", "clean", "--yes", parsed.conversationId], {
        cwd: workDir,
        timeout: 15000,
        windowsHide: true,
      }).catch(() => {});
    }
    return {
      response: parsed.response,
      durationSeconds: parsed.durationSeconds,
      wallSeconds: wallSec,
      usage: parsed.usage,
      providerId: provider.id,
      modelId: model.id,
    };
  }

  if (provider.id === "wb") {
    const cbBin = resolveCodebuddyBin();
    if (!cbBin) {
      throw new Error("未检测到 WorkBuddy / CodeBuddy CLI (codebuddy)，请确认已安装并登录 codebuddy。");
    }
    const args = [
      "-p",
      "--no-session-persistence",
      "--output-format",
      "json",
      "--model",
      model.id,
    ];
    const { stdout } = await runWithStdin(cbBin, args, {
      cwd: workDir,
      stdinText: promptText,
      timeoutMs: 120000,
      env: { CODEBUDDY_SKIP_GIT_BASH_CHECK: "1" },
    });
    const wallSec = Number(((Date.now() - startedAt) / 1000).toFixed(1));
    const parsed = parseCodebuddyOutput(stdout, wallSec);
    return {
      response: parsed.response,
      durationSeconds: parsed.durationSeconds,
      wallSeconds: wallSec,
      usage: parsed.usage,
      providerId: provider.id,
      modelId: model.id,
    };
  }

  if (provider.id === "dsh") {
    const dshBin = resolveDshBin();
    const acpxBin = resolveAcpxBin();
    if (!dshBin || !acpxBin) {
      throw new Error("未检测到 DeepSeek Harness (dsh) 或 acpx CLI，请先安装并完成 dsh 登录配置。");
    }
    const args = ["--format", "quiet", "--deny-all", "--timeout", "120"];
    if (model.id && model.id !== "default") {
      args.push("--model", model.id);
    }
    args.push("deepseek-harness", "exec");
    const { stdout } = await runWithStdin(acpxBin, args, {
      cwd: workDir,
      stdinText: promptText,
      timeoutMs: 125000,
    });
    const wallSec = Number(((Date.now() - startedAt) / 1000).toFixed(1));
    return {
      response: String(stdout || "").trim(),
      durationSeconds: wallSec,
      wallSeconds: wallSec,
      usage: null,
      providerId: provider.id,
      modelId: model.id,
    };
  }

  if (provider.id === "acpx") {
    const acpxBin = resolveAcpxBin();
    if (!acpxBin) {
      throw new Error("未检测到 acpx CLI，请先执行 npm i -g acpx 并确认目标 Agent 已登录。");
    }
    const agentName = model.id;
    const args = ["--format", "quiet", "--deny-all", "--timeout", "120", agentName, "exec"];
    const { stdout } = await runWithStdin(acpxBin, args, {
      cwd: workDir,
      stdinText: promptText,
      timeoutMs: 125000,
    });
    const wallSec = Number(((Date.now() - startedAt) / 1000).toFixed(1));
    return {
      response: String(stdout || "").trim(),
      durationSeconds: wallSec,
      wallSeconds: wallSec,
      usage: null,
      providerId: provider.id,
      modelId: agentName,
    };
  }

  throw new Error(`不支持的引擎：${providerId}`);
}
