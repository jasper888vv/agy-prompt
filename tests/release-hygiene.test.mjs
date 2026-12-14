import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

const readText = (relativePath) =>
  fs.readFileSync(path.join(ROOT, relativePath), "utf8");

const readJson = (relativePath) => JSON.parse(readText(relativePath));

function walkFiles(relativeDir) {
  const absoluteDir = path.join(ROOT, relativeDir);
  if (!fs.existsSync(absoluteDir)) return [];
  const result = [];
  for (const entry of fs.readdirSync(absoluteDir, { withFileTypes: true })) {
    const relativePath = `${relativeDir}/${entry.name}`;
    if (entry.isDirectory()) {
      result.push(...walkFiles(relativePath));
    } else if (entry.isFile()) {
      result.push(relativePath);
    }
  }
  return result;
}

const SEMVER_PATTERN =
  /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

// 1. LICENSE

test("LICENSE 存在、非空且为 MIT 许可证", () => {
  const license = readText("LICENSE");
  assert.ok(license.trim().length > 0, "LICENSE 不能为空");
  assert.match(license, /MIT License/);
  assert.match(license, /Permission is hereby granted/);
});

// 2. .gitignore

test(".gitignore 忽略 node_modules/ 且未整目录忽略 dist/", () => {
  const gitignore = readText(".gitignore");
  assert.match(gitignore, /node_modules\//);
  const patterns = gitignore
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"))
    .map((line) => line.replace(/^!/, ""));
  const ignoresDist = patterns.some((pattern) =>
    /^\/?dist\/?(\/\*)?$/.test(pattern),
  );
  assert.equal(ignoresDist, false, "dist/ 必须保留在仓库中，不能被整目录忽略");
});

// 3. mcp_config.json

test("mcp_config.json 合法且只使用插件占位符路径", () => {
  const raw = readText("mcp_config.json");
  const config = JSON.parse(raw);
  assert.equal(typeof config, "object");
  assert.ok(config !== null);
  assert.match(raw, /\$\{PLUGIN_ROOT\}/);
  assert.match(raw, /\$\{PLUGIN_DATA\}/);
  assert.doesNotMatch(raw, /[A-Z]:[\\/]{1,2}/i, "不能包含 Windows 盘符绝对路径");
  assert.doesNotMatch(raw, /\/Users\//, "不能包含个人主目录绝对路径");
});

// 4. 版本号同步

test("plugin.json 与 package.json 的 version 一致且为语义版本号", () => {
  const pluginVersion = readJson("plugin.json").version;
  const packageVersion = readJson("package.json").version;
  assert.equal(typeof pluginVersion, "string");
  assert.equal(typeof packageVersion, "string");
  assert.match(pluginVersion, SEMVER_PATTERN);
  assert.match(packageVersion, SEMVER_PATTERN);
  assert.equal(pluginVersion, packageVersion, "plugin.json 与 package.json 版本号不同步");
});

// 5. 源码卫生

test("源码不含硬编码个人路径与疑似明文密钥", () => {
  const files = [
    ...walkFiles("src"),
    ...walkFiles("examples"),
    "mcp_config.json",
    "plugin.json",
  ];
  const forbidden = [
    { name: "个人目录路径", pattern: /C:\\Users\\|C:\/Users\/|\/Users\/|Users\\AW/ },
    { name: "疑似明文密钥", pattern: /\bsk-|\bAIza|\bghp_|\bgho_/ },
  ];
  const violations = [];
  for (const file of files) {
    const content = readText(file);
    for (const { name, pattern } of forbidden) {
      if (pattern.test(content)) {
        violations.push(`${file}: 含${name}（${pattern}）`);
      }
    }
  }
  assert.deepEqual(violations, []);
});

// 6. 构建产物

test("dist/app.html 与 dist/server.mjs 存在且非空", () => {
  for (const file of ["dist/app.html", "dist/server.mjs"]) {
    const content = readText(file);
    assert.ok(content.trim().length > 0, `${file} 不能为空`);
  }
});
