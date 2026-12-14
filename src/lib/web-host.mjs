import http from "node:http";

const MAX_BODY_BYTES = 2 * 1024 * 1024;
const ALLOWED_ORIGIN_RE = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i;

function isOriginAllowed(originHeader) {
  if (!originHeader) return true;
  return ALLOWED_ORIGIN_RE.test(String(originHeader).trim());
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error("请求体过大"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8").trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("无效的 JSON 请求体"));
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

/**
 * 创建本地回环 Web 服务（仅监听 127.0.0.1），供 WorkBuddy / dsh / 浏览器等非 Antigravity 场景直接使用完整界面。
 */
export function createLocalWebServer({ readAppHtml, dispatchTool, version = "1.4.0" }) {
  return http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (!isOriginAllowed(origin)) {
      sendJson(res, 403, { error: "Forbidden origin" });
      return;
    }

    const urlPath = (req.url || "/").split("?")[0];

    if (req.method === "GET" && (urlPath === "/" || urlPath === "/index.html")) {
      try {
        const html = readAppHtml();
        res.writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
        });
        res.end(html);
      } catch (err) {
        sendJson(res, 500, { error: err?.message || "读取界面文件失败" });
      }
      return;
    }

    if (req.method === "GET" && urlPath === "/health") {
      sendJson(res, 200, { ok: true, mode: "web", version });
      return;
    }

    if (req.method === "POST" && urlPath === "/api/tool") {
      try {
        const body = await readJsonBody(req);
        const toolName = typeof body?.name === "string" ? body.name.trim() : "";
        const toolArgs =
          body?.arguments && typeof body.arguments === "object" ? body.arguments : {};
        if (!toolName) {
          sendJson(res, 400, { isError: true, content: [{ type: "text", text: "缺少工具名 name" }] });
          return;
        }
        const result = await dispatchTool(toolName, toolArgs);
        sendJson(res, 200, result);
      } catch (err) {
        sendJson(res, 500, {
          isError: true,
          content: [{ type: "text", text: err?.message || "执行失败" }],
        });
      }
      return;
    }

    sendJson(res, 404, { error: "Not found" });
  });
}

export function startLocalWebServer({
  readAppHtml,
  dispatchTool,
  port = 4321,
  host = "127.0.0.1",
  version = "1.4.0",
}) {
  const server = createLocalWebServer({ readAppHtml, dispatchTool, version });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      const addr = server.address();
      const actualPort = typeof addr === "object" && addr ? addr.port : port;
      resolve({
        server,
        host,
        port: actualPort,
        url: `http://${host}:${actualPort}`,
      });
    });
  });
}
