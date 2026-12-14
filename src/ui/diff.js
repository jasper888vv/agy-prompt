// 纯函数模块：不依赖 document / window，可在浏览器 ESM 与 Node ESM 下直接运行。

/** 安全转义 HTML 特殊字符，用于把用户文本写入 HTML 字符串。 */
export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// 换行符 | 连续空白（不含换行）| 英文单词 / 数字串 | 其余（中文、标点、emoji 等）按单字切分
const TOKEN_PATTERN = /\n|[^\S\n]+|[A-Za-z0-9_]+|[\s\S]/gu;

/**
 * 把文本切分为适合中英文混排对比的词元数组，拼接后可无损还原原文。
 */
export function tokenizeForDiff(text) {
  return String(text ?? "").match(TOKEN_PATTERN) ?? [];
}

// 词元级 LCS 的规模上限：lenA * lenB <= 该值时走词元级，否则降级为行级
const MAX_TOKEN_CELLS = 360000;

/**
 * 基于 LCS 计算两组词元的差异操作序列（已按原文顺序排列）。
 * 平局时让“删除”排在“新增”之前，便于阅读。
 */
function lcsOps(a, b) {
  const n = a.length;
  const m = b.length;
  const width = m + 1;
  const dp = new Uint32Array((n + 1) * width);

  for (let i = 1; i <= n; i++) {
    const token = a[i - 1];
    const row = i * width;
    const prev = row - width;
    for (let j = 1; j <= m; j++) {
      dp[row + j] =
        token === b[j - 1]
          ? dp[prev + j - 1] + 1
          : Math.max(dp[prev + j], dp[row + j - 1]);
    }
  }

  const ops = [];
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1]) {
      ops.push(["equal", a[i - 1]]);
      i--;
      j--;
    } else if (dp[i * width + j - 1] >= dp[(i - 1) * width + j]) {
      ops.push(["add", b[j - 1]]);
      j--;
    } else {
      ops.push(["del", a[i - 1]]);
      i--;
    }
  }
  while (i > 0) ops.push(["del", a[--i]]);
  while (j > 0) ops.push(["add", b[--j]]);
  ops.reverse();
  return ops;
}

/** 把文本按行切分，每个词元自带行尾换行符，拼接后可无损还原原文。 */
function tokenizeLines(text) {
  const lines = text.split("\n");
  return lines.map((line, index) => (index < lines.length - 1 ? line + "\n" : line));
}

function countChars(text) {
  let count = 0;
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) !== 10) count++;
  }
  return count;
}

/**
 * 计算两段文本的差异。
 *
 * - 词元规模 lenA * lenB <= 360000 时使用词元级 LCS，得到细腻的中文增删对比；
 * - 超过阈值时自动降级为按行级 LCS，避免 UI 卡顿。
 *
 * @returns {{
 *   chunks: Array<{ type: "equal" | "add" | "del", text: string }>,
 *   stats: { addedChars: number, removedChars: number, unchangedChars: number, hasChanges: boolean }
 * }}
 */
export function computeTextDiff(beforeText, afterText) {
  const before = String(beforeText ?? "");
  const after = String(afterText ?? "");

  const tokensA = tokenizeForDiff(before);
  const tokensB = tokenizeForDiff(after);
  const useTokenLevel = tokensA.length * tokensB.length <= MAX_TOKEN_CELLS;
  const ops = useTokenLevel
    ? lcsOps(tokensA, tokensB)
    : lcsOps(tokenizeLines(before), tokenizeLines(after));

  const chunks = [];
  let addedChars = 0;
  let removedChars = 0;
  let unchangedChars = 0;

  for (const [type, text] of ops) {
    if (text.length === 0) continue;
    const last = chunks[chunks.length - 1];
    if (last && last.type === type) {
      last.text += text;
    } else {
      chunks.push({ type, text });
    }
    if (type === "add") addedChars += countChars(text);
    else if (type === "del") removedChars += countChars(text);
    else unchangedChars += countChars(text);
  }

  return {
    chunks,
    stats: {
      addedChars,
      removedChars,
      unchangedChars,
      hasChanges: addedChars > 0 || removedChars > 0,
    },
  };
}

const CHUNK_TAGS = { equal: ["span", "diff-equal"], add: ["ins", "diff-add"], del: ["del", "diff-del"] };

/**
 * 渲染带统计栏与差异正文的对比视图 HTML 字符串（所有用户文本均已转义）。
 */
export function renderDiffViewHtml(
  beforeText,
  afterText,
  { beforeLabel, afterLabel, lang = "zh" } = {},
) {
  const isEn = lang === "en";
  const resolvedBefore = beforeLabel ?? (isEn ? "Draft" : "原草稿");
  const resolvedAfter = afterLabel ?? (isEn ? "Optimized" : "优化后");
  const { chunks, stats } = computeTextDiff(beforeText, afterText);

  const emptyText = isEn ? "No changes detected." : "优化前后内容一致，未检测到改动";
  const body = stats.hasChanges
    ? chunks
        .map(({ type, text }) => {
          const [tag, cls] = CHUNK_TAGS[type];
          return `<${tag} class="${cls}">${escapeHtml(text)}</${tag}>`;
        })
        .join("")
    : `<div class="diff-empty">${emptyText}</div>`;

  const prefix = isEn ? "Diff: " : "对比：";
  const unit = isEn ? " chars" : " 字";

  return (
    `<div class="diff-view">` +
    `<div class="diff-summary">` +
    `<span class="diff-baseline">${prefix}${escapeHtml(resolvedBefore)} → ${escapeHtml(resolvedAfter)}</span>` +
    `<span class="diff-stat-add">+${stats.addedChars}${unit}</span>` +
    `<span class="diff-stat-del">-${stats.removedChars}${unit}</span>` +
    `</div>` +
    `<div class="diff-body">${body}</div>` +
    `</div>`
  );
}
