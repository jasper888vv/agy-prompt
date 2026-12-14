import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const distDir = path.join(root, "dist");
fs.mkdirSync(distDir, { recursive: true });

// 解析依赖目录：优先使用本项目 node_modules，兼容回退共享依赖目录
const localNodeModules = path.join(root, "node_modules");
const fallbackNodeModules = [
  process.env.SHARED_NODE_MODULES,
  path.resolve(root, "..", "skill-toggle", "node_modules"),
].filter(Boolean);

let nodeModulesDir = null;
for (const dir of [localNodeModules, ...fallbackNodeModules]) {
  if (fs.existsSync(path.join(dir, "esbuild", "lib", "main.js"))) {
    nodeModulesDir = dir;
    break;
  }
}
if (!nodeModulesDir) {
  console.error("未找到构建依赖 esbuild，请先在项目根目录运行 npm install。");
  process.exit(1);
}

const esbuildPkg = await import(pathToFileURL(path.join(nodeModulesDir, "esbuild", "lib", "main.js")).href);

const appResult = await esbuildPkg.build({
  entryPoints: [path.join(root, "src", "app.js")],
  bundle: true,
  format: "esm",
  target: ["es2022"],
  minify: true,
  write: false,
  nodePaths: [nodeModulesDir],
});

const appCode = appResult.outputFiles[0].text;
const template = fs.readFileSync(path.join(root, "src", "template.html"), "utf8");
const safeCode = appCode.replace(/<\/script>/gi, "<\\/script>");
const finalHtml = template.replace("/*__INLINE_APP_BUNDLE__*/", () => safeCode);
fs.writeFileSync(path.join(distDir, "app.html"), finalHtml, "utf8");

await esbuildPkg.build({
  entryPoints: [path.join(root, "src", "server.mjs")],
  bundle: true,
  platform: "node",
  format: "esm",
  target: ["node20"],
  outfile: path.join(distDir, "server.mjs"),
  nodePaths: [nodeModulesDir],
  banner: {
    js: 'import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);',
  },
});

console.log(
  `Built dist/app.html (${(Buffer.byteLength(finalHtml) / 1024).toFixed(1)} KB) and dist/server.mjs`,
);
