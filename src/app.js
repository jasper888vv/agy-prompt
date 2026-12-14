import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";
import {
  FOUR_SENTENCE_MODE_ID,
  buildFourSentencePrompt,
  createEmptyFourSentenceState,
  createExampleFourSentenceState,
} from "./lib/four-sentence.mjs";
import { escapeHtml, renderDiffViewHtml } from "./ui/diff.js";
import {
  collectClarifyAnswers,
  hasAnyClarifySelection,
  renderClarifyCardHtml,
  toggleClarifyOption,
} from "./ui/clarify-panel.js";
import {
  getFourSentenceFillStats,
  renderFourSentencePanelHtml,
} from "./ui/four-sentence-panel.js";
import {
  getModeDisplay,
  getModelHint,
  localizeDiffBaseLabel,
  normalizeLang,
  t,
} from "./ui/i18n.js";

const app = new App({ name: "Prompt Optimizer", version: "1.5.0" }, {});

function cloneFourSentenceRaw(raw) {
  const base = createEmptyFourSentenceState();
  if (!raw || typeof raw !== "object") return base;
  return {
    audiencePain: typeof raw.audiencePain === "string" ? raw.audiencePain : "",
    coreFlow: typeof raw.coreFlow === "string" ? raw.coreFlow : "",
    exclusions: typeof raw.exclusions === "string" ? raw.exclusions : "",
    acceptance: typeof raw.acceptance === "string" ? raw.acceptance : "",
    antiPitfall: raw.antiPitfall === true,
  };
}

function hasPlaceholderPattern(text) {
  return /(\[(?:粘贴|输入|填写|你的|请在此|your_|paste |insert |TODO)[^\]]{0,40}\]|\{[A-Za-z_][A-Za-z0-9_ ]{1,30}\}|<(?:your_|paste_|insert_)[^>]{1,30}>|_{4,})/i.test(
    String(text || ""),
  );
}

const state = {
  transport: "mcp", // "mcp" | "web"
  lang: "zh",
  providers: [
    {
      id: "agy",
      label: "Antigravity (agy)",
      shortLabel: "agy",
      available: true,
      models: [
        { id: "gemini-4-hydrogen-high", label: "Gemini 4 Hydrogen (High)", hint: "均衡高质 · 推荐" },
      ],
    },
  ],
  provider: "agy",
  models: [
    { id: "gemini-4-hydrogen-high", label: "Gemini 4 Hydrogen (High)", hint: "均衡高质 · 推荐" },
  ],
  modes: [
    { id: "auto", label: "智能适配", source: "builtin" },
  ],
  modesDir: "",
  model: "gemini-4-hydrogen-high",
  mode: "auto",
  draft: "",
  optimized: "",
  fourSentence: createEmptyFourSentenceState(),
  stashedNormal: null,
  lastMeta: null,
  history: [],
  busy: false,
  busyKind: "optimize", // "optimize" | "clarify" | "refine"
  canSendMessage: true,
  clarifyEnabled: false,
  clarifyQuestions: [],
  clarifySelections: {},
  clarifyExtraNote: "",
  showDiff: false,
  diffBase: "",
  diffBaseLabel: "原草稿",
  saveTimer: null,
  toastTimer: null,
};

const els = {
  appTitle: document.getElementById("appTitle"),
  appBadge: document.getElementById("appBadge"),
  btnLangToggle: document.getElementById("btnLangToggle"),
  providerSelect: document.getElementById("providerSelect"),
  modelSelect: document.getElementById("modelSelect"),
  modeRow: document.getElementById("modeRow"),
  btnRefreshModes: document.getElementById("btnRefreshModes"),
  singleDraftCard: document.getElementById("singleDraftCard"),
  singleCardTitle: document.getElementById("singleCardTitle"),
  singleShortcutHint: document.getElementById("singleShortcutHint"),
  fourSentenceCard: document.getElementById("fourSentenceCard"),
  draftInput: document.getElementById("draftInput"),
  draftCount: document.getElementById("draftCount"),
  btnOptimize: document.getElementById("btnOptimize"),
  chkClarify: document.getElementById("chkClarify"),
  clarifyToggleLabel: document.getElementById("clarifyToggleLabel"),
  clarifyToggleText: document.getElementById("clarifyToggleText"),
  btnClearDraft: document.getElementById("btnClearDraft"),
  loadingBar: document.getElementById("loadingBar"),
  loadingText: document.getElementById("loadingText"),
  clarifySection: document.getElementById("clarifySection"),
  outputCardTitle: document.getElementById("outputCardTitle"),
  metaPills: document.getElementById("metaPills"),
  btnToggleDiff: document.getElementById("btnToggleDiff"),
  optimizedOutput: document.getElementById("optimizedOutput"),
  diffContainer: document.getElementById("diffContainer"),
  btnSend: document.getElementById("btnSend"),
  btnCopy: document.getElementById("btnCopy"),
  btnRefine: document.getElementById("btnRefine"),
  sendHint: document.getElementById("sendHint"),
  historyTitle: document.getElementById("historyTitle"),
  historyList: document.getElementById("historyList"),
  btnClearHistory: document.getElementById("btnClearHistory"),
  toast: document.getElementById("toast"),
};

function isFourSentenceMode() {
  return state.mode === FOUR_SENTENCE_MODE_ID;
}

function showToast(msg, isError = false) {
  els.toast.textContent = msg;
  els.toast.classList.toggle("is-error", isError);
  els.toast.classList.add("is-visible");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    els.toast.classList.remove("is-visible");
  }, 2600);
}

function formatTime(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString(state.lang === "en" ? "en-US" : "zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function syncFourSentenceLivePreview({ forceOutput = true } = {}) {
  const assembled = buildFourSentencePrompt(state.fourSentence, { lang: state.lang });
  state.diffBase = assembled;
  state.diffBaseLabel = "4句话原稿";
  if (forceOutput) {
    state.optimized = assembled;
    state.showDiff = false;
    state.lastMeta = assembled
      ? {
          mode: FOUR_SENTENCE_MODE_ID,
          modeLabel: getModeDisplay({ id: FOUR_SENTENCE_MODE_ID, source: "builtin" }, state.lang).label,
          placeholderClean: !hasPlaceholderPattern(assembled),
          isLivePreview: true,
          diffBase: assembled,
          diffBaseLabel: "4句话原稿",
        }
      : null;
  }
}

async function callTool(name, args = {}) {
  if (state.transport === "web") {
    const res = await fetch("/api/tool", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, arguments: args }),
    });
    const data = await res.json();
    if (!res.ok && !data?.content) {
      throw new Error(data?.error || `HTTP ${res.status}`);
    }
    return data;
  }
  return app.callServerTool({ name, arguments: args });
}

function getCurrentProviderObj() {
  return state.providers.find((p) => p.id === state.provider) || state.providers[0];
}

function applyServerState(sc) {
  if (!sc || typeof sc !== "object") return;
  if (sc.lang === "zh" || sc.lang === "en") state.lang = normalizeLang(sc.lang);
  if (Array.isArray(sc.providers) && sc.providers.length) state.providers = sc.providers;
  if (typeof sc.provider === "string") state.provider = sc.provider;
  const prov = getCurrentProviderObj();
  if (prov && Array.isArray(prov.models) && prov.models.length) {
    state.models = prov.models;
  } else if (Array.isArray(sc.models) && sc.models.length) {
    state.models = sc.models;
  }
  if (Array.isArray(sc.modes) && sc.modes.length) state.modes = sc.modes;
  if (typeof sc.modesDir === "string") state.modesDir = sc.modesDir;
  if (typeof sc.model === "string") state.model = sc.model;
  if (!state.models.some((m) => m.id === state.model) && state.models.length) {
    state.model = state.models[0].id;
  }
  if (typeof sc.mode === "string") state.mode = sc.mode;
  if (typeof sc.draft === "string") state.draft = sc.draft;
  if (sc.fourSentence && typeof sc.fourSentence === "object") {
    state.fourSentence = cloneFourSentenceRaw(sc.fourSentence);
  }
  if (typeof sc.optimized === "string") state.optimized = sc.optimized;
  if (sc.lastMeta !== undefined) {
    state.lastMeta = sc.lastMeta;
    if (sc.lastMeta && typeof sc.lastMeta.diffBase === "string") {
      state.diffBase = sc.lastMeta.diffBase;
      state.diffBaseLabel = sc.lastMeta.diffBaseLabel || "原草稿";
    }
  }
  if (Array.isArray(sc.history)) state.history = sc.history;

  if (isFourSentenceMode() && !state.optimized.trim()) {
    syncFourSentenceLivePreview({ forceOutput: true });
  }
}

function clearClarifyState() {
  state.clarifyQuestions = [];
  state.clarifySelections = {};
  state.clarifyExtraNote = "";
}

function renderStaticChrome() {
  const lang = state.lang;
  document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
  document.title = t(lang, "appTitle");

  els.appTitle.textContent = t(lang, "appTitle");
  els.appBadge.textContent = t(lang, "appBadge");
  els.btnLangToggle.textContent = t(lang, "langToggleLabel");
  els.btnLangToggle.title = t(lang, "langToggleTitle");
  els.btnLangToggle.disabled = state.busy;
  els.providerSelect.title = t(lang, "providerSelectTitle");
  els.modelSelect.title = t(lang, "modelSelectTitle");

  els.btnRefreshModes.textContent = t(lang, "refreshModes");
  els.btnRefreshModes.title = state.modesDir
    ? t(lang, "refreshModesTitleWithDir", state.modesDir)
    : t(lang, "refreshModesTitle");

  els.singleCardTitle.textContent = t(lang, "singleCardTitle");
  els.singleShortcutHint.textContent = t(lang, "singleShortcutHint");
  els.draftInput.placeholder = t(lang, "draftPlaceholder");
  els.clarifyToggleLabel.title = t(lang, "clarifyToggleTitle");
  els.clarifyToggleText.textContent = t(lang, "clarifyToggleText");
  els.btnClearDraft.textContent = t(lang, "btnClearDraft");

  els.outputCardTitle.textContent = t(lang, "outputCardTitle");
  els.optimizedOutput.placeholder = isFourSentenceMode()
    ? t(lang, "outputPlaceholderFourSentence")
    : t(lang, "outputPlaceholder");
  els.btnToggleDiff.title = t(lang, "btnDiffTitle");
  els.btnSend.textContent = t(lang, "btnSend");
  els.btnCopy.textContent = t(lang, "btnCopy");
  els.btnRefine.textContent = t(lang, "btnRefine");

  els.historyTitle.textContent = t(lang, "historyTitle");
  els.btnClearHistory.textContent = t(lang, "btnClearHistory");
}

function renderProviders() {
  const unavailableTag = t(state.lang, "providerUnavailableTag");
  els.providerSelect.innerHTML = state.providers
    .map((p) => {
      const selected = p.id === state.provider ? "selected" : "";
      const suffix = p.available === false ? ` (${unavailableTag})` : "";
      return `<option value="${escapeHtml(p.id)}" ${selected}>${escapeHtml(p.label + suffix)}</option>`;
    })
    .join("");
  els.providerSelect.disabled = state.busy;
}

function renderModels() {
  els.modelSelect.innerHTML = state.models
    .map((m) => {
      const selected = m.id === state.model ? "selected" : "";
      const hint = getModelHint(m, state.lang);
      const txt = hint ? `${m.label} · ${hint}` : m.label;
      return `<option value="${escapeHtml(m.id)}" ${selected}>${escapeHtml(txt)}</option>`;
    })
    .join("");
  els.modelSelect.disabled = state.busy;
}

function renderModes() {
  els.modeRow.innerHTML = state.modes
    .map((m) => {
      const active = m.id === state.mode ? "is-active" : "";
      const isCustom = m.source === "custom";
      const customCls = isCustom ? "is-custom" : "";
      const disp = getModeDisplay(m, state.lang);
      const tipParts = [
        disp.hint,
        isCustom && m.fileName ? t(state.lang, "customTemplateTip", m.fileName) : "",
      ].filter(Boolean);
      const tag = isCustom ? `<span class="mode-tag">md</span>` : "";
      return `<button class="mode-chip ${active} ${customCls}" type="button" data-mode="${escapeHtml(m.id)}" title="${escapeHtml(tipParts.join(" | "))}" ${state.busy ? "disabled" : ""}>${escapeHtml(disp.label)}${tag}</button>`;
    })
    .join("");

  els.btnRefreshModes.disabled = state.busy;
}

function renderFourSentenceCard({ preserveFocus = false } = {}) {
  if (!isFourSentenceMode()) {
    els.fourSentenceCard.hidden = true;
    els.singleDraftCard.hidden = false;
    return;
  }

  els.singleDraftCard.hidden = true;
  els.fourSentenceCard.hidden = false;

  const activeInside =
    preserveFocus &&
    document.activeElement &&
    els.fourSentenceCard.contains(document.activeElement) &&
    els.fourSentenceCard.querySelector("[data-fs-field]");

  if (activeInside) {
    updateFourSentenceControlsInPlace();
    return;
  }

  els.fourSentenceCard.innerHTML = renderFourSentencePanelHtml(state.fourSentence, {
    busy: state.busy,
    lang: state.lang,
  });
}

function updateFourSentenceControlsInPlace() {
  const isEn = state.lang === "en";
  const { filledCount, totalCount, hasAny } = getFourSentenceFillStats(state.fourSentence, state.lang);
  const countEl = els.fourSentenceCard.querySelector("#fsFilledCount");
  if (countEl) {
    countEl.textContent = isEn
      ? `${filledCount}/${totalCount} filled`
      : `已填 ${filledCount}/${totalCount} 项`;
  }

  const hintEl = els.fourSentenceCard.querySelector("#fsStatusHint");
  if (hintEl) {
    if (isEn) {
      if (filledCount === 0) hintEl.textContent = "Fill any 1 box to live-preview";
      else if (filledCount < totalCount) hintEl.textContent = "Live-built (empty boxes skipped, no placeholders)";
      else hintEl.textContent = "All 4 filled — send directly or polish with AI";
    } else {
      if (filledCount === 0) hintEl.textContent = "填满任意 1 项即实时预览";
      else if (filledCount < totalCount) hintEl.textContent = "已实时生成（未填项自动略过，零占位符）";
      else hintEl.textContent = "4 项已齐，可直接发送或继续 AI 润色";
    }
  }

  const optBtn = els.fourSentenceCard.querySelector("#btnFsOptimize");
  if (optBtn) optBtn.disabled = state.busy || !hasAny;

  const clearBtn = els.fourSentenceCard.querySelector("#btnFsClear");
  if (clearBtn) clearBtn.disabled = state.busy || !hasAny;

  const fillBtn = els.fourSentenceCard.querySelector("#btnFsFillExample");
  if (fillBtn) fillBtn.disabled = state.busy;

  const chk = els.fourSentenceCard.querySelector("#chkAntiPitfall");
  if (chk) {
    chk.checked = Boolean(state.fourSentence.antiPitfall);
    chk.disabled = state.busy;
    const toggleLabel = chk.closest(".fs-pitfall-toggle");
    if (toggleLabel) toggleLabel.classList.toggle("is-checked", chk.checked);
  }
}

function renderClarifyPanel() {
  if (isFourSentenceMode() || !state.clarifyQuestions.length) {
    els.clarifySection.hidden = true;
    els.clarifySection.innerHTML = "";
    return;
  }
  els.clarifySection.hidden = false;
  els.clarifySection.innerHTML = renderClarifyCardHtml(
    state.clarifyQuestions,
    state.clarifySelections,
    {
      extraNote: state.clarifyExtraNote,
      busy: state.busy,
      lang: state.lang,
    },
  );
}

function renderMetaPills() {
  const lang = state.lang;
  const text = state.optimized || "";
  if (!text.trim()) {
    els.metaPills.innerHTML = "";
    return;
  }
  const pills = [];
  pills.push(`<span class="pill">${escapeHtml(t(lang, "charCount", text.trim().length))}</span>`);
  if (state.lastMeta) {
    if (state.lastMeta.isLivePreview) {
      pills.push(`<span class="pill">${escapeHtml(t(lang, "pillLivePreview"))}</span>`);
    } else if (state.lastMeta.durationSeconds) {
      pills.push(`<span class="pill">${escapeHtml(state.lastMeta.durationSeconds)}s</span>`);
    }
    if (state.lastMeta.usedClarify) {
      pills.push(`<span class="pill">${escapeHtml(t(lang, "pillClarified"))}</span>`);
    }
    if (state.lastMeta.placeholderClean === true) {
      pills.push(`<span class="pill pill-ok">${escapeHtml(t(lang, "pillPlaceholderOk"))}</span>`);
    } else if (state.lastMeta.placeholderClean === false) {
      pills.push(`<span class="pill pill-warn">${escapeHtml(t(lang, "pillPlaceholderWarn"))}</span>`);
    }
  }
  els.metaPills.innerHTML = pills.join("");
}

function renderOutputArea() {
  const lang = state.lang;
  const hasOptimized = Boolean(state.optimized.trim());
  if (!hasOptimized && state.showDiff) {
    state.showDiff = false;
  }

  els.btnToggleDiff.disabled = state.busy || !hasOptimized;
  els.btnToggleDiff.classList.toggle("is-active", state.showDiff);
  els.btnToggleDiff.textContent = state.showDiff ? t(lang, "btnDiffHide") : t(lang, "btnDiffShow");

  els.btnCopy.disabled = state.busy || !hasOptimized;
  els.btnRefine.disabled = state.busy || !hasOptimized;
  els.btnSend.disabled = state.busy || !hasOptimized || !state.canSendMessage;

  if (!state.canSendMessage) {
    els.sendHint.textContent =
      state.transport === "web" ? t(lang, "sendHintWeb") : t(lang, "sendHintGlobal");
  } else if (state.showDiff) {
    els.sendHint.textContent = t(lang, "sendHintDiff");
  } else {
    els.sendHint.textContent = t(lang, "sendHintNormal");
  }

  if (state.showDiff && hasOptimized) {
    els.optimizedOutput.hidden = true;
    els.diffContainer.hidden = false;
    const baseText =
      state.diffBase ||
      (isFourSentenceMode()
        ? buildFourSentencePrompt(state.fourSentence, { lang })
        : state.draft) ||
      "";
    const rawBaseLabel = state.diffBase
      ? state.diffBaseLabel || (isFourSentenceMode() ? "4句话原稿" : "原草稿")
      : isFourSentenceMode()
        ? "4句话原稿"
        : "原草稿";
    els.diffContainer.innerHTML = renderDiffViewHtml(baseText, state.optimized, {
      beforeLabel: localizeDiffBaseLabel(rawBaseLabel, lang),
      afterLabel: t(lang, "diffAfterLabel"),
      lang,
    });
  } else {
    els.diffContainer.hidden = true;
    els.diffContainer.innerHTML = "";
    els.optimizedOutput.hidden = false;
    if (els.optimizedOutput.value !== state.optimized) {
      els.optimizedOutput.value = state.optimized;
    }
  }
}

function renderHistory() {
  const lang = state.lang;
  if (!state.history.length) {
    els.historyList.innerHTML = `<div class="hint-text">${escapeHtml(t(lang, "historyEmpty"))}</div>`;
    els.btnClearHistory.disabled = true;
    return;
  }
  els.btnClearHistory.disabled = state.busy;
  els.historyList.innerHTML = state.history
    .map((h, idx) => {
      const provObj = state.providers.find((p) => p.id === h.provider);
      const allProvModels = provObj?.models || state.models;
      const modelObj = allProvModels.find((m) => m.id === h.model);
      const modelLabel = modelObj ? modelObj.label : h.model;
      const provPrefix = h.provider ? `[${h.provider}] ` : "";
      const modeObj = state.modes.find((m) => m.id === h.mode);
      const localizedModeLabel = modeObj
        ? getModeDisplay(modeObj, lang).label
        : h.modeLabel || "";
      const modeTag = localizedModeLabel ? ` · ${localizedModeLabel}` : "";
      const clarifyTag = h.usedClarify ? ` · ${t(lang, "historyClarifyTag")}` : "";
      return `
        <div class="history-item" data-history-idx="${idx}">
          <div class="history-top">
            <span>${escapeHtml(provPrefix)}${escapeHtml(modelLabel)}${escapeHtml(modeTag)}${escapeHtml(clarifyTag)} · ${escapeHtml(h.durationSeconds ?? "-")}s</span>
            <span>${escapeHtml(formatTime(h.createdAt))}</span>
          </div>
          <div class="history-draft">${escapeHtml(h.draft)}</div>
          <div class="history-preview">${escapeHtml(h.optimized)}</div>
        </div>
      `;
    })
    .join("");
}

function render({ preserveFourSentenceFocus = false } = {}) {
  const lang = state.lang;
  renderStaticChrome();
  renderProviders();
  renderModels();
  renderModes();
  renderFourSentenceCard({ preserveFocus: preserveFourSentenceFocus });

  if (els.draftInput.value !== state.draft) {
    els.draftInput.value = state.draft;
  }
  els.draftCount.textContent = t(lang, "charCount", state.draft.trim().length);

  els.chkClarify.checked = state.clarifyEnabled;
  els.chkClarify.disabled = state.busy;
  els.clarifyToggleLabel.classList.toggle("is-checked", state.clarifyEnabled);
  els.btnOptimize.textContent = state.clarifyEnabled
    ? t(lang, "btnClarifyFirst")
    : t(lang, "btnOptimize");

  els.loadingBar.classList.toggle("is-active", state.busy);
  const currentModelObj = state.models.find((m) => m.id === state.model);
  const modelName = currentModelObj ? currentModelObj.label : state.model;
  if (state.busyKind === "clarify") {
    els.loadingText.textContent = t(lang, "loadingClarify", modelName);
  } else if (state.busyKind === "refine") {
    els.loadingText.textContent = t(lang, "loadingRefine", modelName);
  } else {
    els.loadingText.textContent = t(lang, "loadingOptimize", modelName);
  }

  els.btnOptimize.disabled = state.busy || !state.draft.trim();
  els.btnClearDraft.disabled = state.busy || !state.draft.trim();

  renderClarifyPanel();
  renderMetaPills();
  renderOutputArea();
  renderHistory();
}

function scheduleSave() {
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(() => {
    callTool("app_save_draft", {
      lang: state.lang,
      provider: state.provider,
      draft: state.draft,
      optimized: state.optimized,
      model: state.model,
      mode: state.mode,
      fourSentence: cloneFourSentenceRaw(state.fourSentence),
    }).catch(() => {});
  }, 350);
}

async function requestClarify() {
  const draft = state.draft.trim();
  if (!draft) {
    showToast(t(state.lang, "toastEmptyClarify"), true);
    return;
  }
  state.busy = true;
  state.busyKind = "clarify";
  render();
  try {
    const res = await callTool("app_clarify_prompt", {
      draft,
      provider: state.provider,
      model: state.model,
      mode: state.mode,
    });
    if (res?.isError) {
      showToast(res.content?.[0]?.text || t(state.lang, "toastClarifyFailed"), true);
      return;
    }
    const sc = res?.structuredContent;
    if (sc) {
      applyServerState(sc);
      if (Array.isArray(sc.clarifyQuestions) && sc.clarifyQuestions.length) {
        state.clarifyQuestions = sc.clarifyQuestions;
        state.clarifySelections = {};
        state.clarifyExtraNote = "";
        showToast(t(state.lang, "toastClarifyReady", sc.clarifyQuestions.length));
      } else {
        showToast(t(state.lang, "toastClarifyEmptyResult"), true);
      }
    }
  } catch (err) {
    showToast(t(state.lang, "toastCallFailed", err?.message || err), true);
  } finally {
    state.busy = false;
    render();
  }
}

async function optimizePrompt({
  isRefine = false,
  clarifyAnswers = null,
  clarifyExtraNote = "",
  overrideDraft = null,
} = {}) {
  const draft = typeof overrideDraft === "string" ? overrideDraft.trim() : state.draft.trim();
  const refineBase = isRefine ? state.optimized.trim() : "";
  if (!draft && !refineBase) {
    showToast(
      t(state.lang, isFourSentenceMode() ? "toastEmptyFourSentence" : "toastEmptyDraft"),
      true,
    );
    return;
  }
  state.busy = true;
  state.busyKind = isRefine ? "refine" : "optimize";
  render();
  try {
    const toolArgs = {
      draft: draft || refineBase,
      provider: state.provider,
      model: state.model,
      mode: state.mode,
    };
    if (isRefine) toolArgs.refineBase = refineBase;
    if (Array.isArray(clarifyAnswers) && clarifyAnswers.length) {
      toolArgs.clarifyAnswers = clarifyAnswers;
    }
    if (clarifyExtraNote && clarifyExtraNote.trim()) {
      toolArgs.clarifyExtraNote = clarifyExtraNote.trim();
    }

    const res = await callTool("app_optimize_prompt", toolArgs);
    if (res?.isError) {
      const msg = res.content?.[0]?.text || t(state.lang, "toastOptimizeFailed");
      showToast(msg, true);
      return;
    }
    if (res?.structuredContent) {
      applyServerState(res.structuredContent);
      clearClarifyState();
      if (!state.diffBase) {
        state.diffBase = refineBase || draft;
        state.diffBaseLabel = isRefine
          ? "上一版"
          : isFourSentenceMode()
            ? "4句话原稿"
            : "原草稿";
      }
      showToast(t(state.lang, isRefine ? "toastRefineDone" : "toastOptimizeDone"));
    }
  } catch (err) {
    showToast(t(state.lang, "toastCallFailed", err?.message || err), true);
  } finally {
    state.busy = false;
    render();
  }
}

function optimizeFromFourSentence() {
  const assembled = buildFourSentencePrompt(state.fourSentence, { lang: state.lang });
  if (!assembled) {
    showToast(t(state.lang, "toastEmptyFourSentence"), true);
    return;
  }
  optimizePrompt({ isRefine: false, overrideDraft: assembled });
}

async function reloadCustomModes() {
  if (state.busy) return;
  try {
    const res = await callTool("app_reload_modes", {});
    if (res?.structuredContent) {
      applyServerState(res.structuredContent);
      const customCount = state.modes.filter((m) => m.source === "custom").length;
      showToast(t(state.lang, "toastModesReloaded", customCount));
      render();
    }
  } catch (err) {
    showToast(t(state.lang, "toastModesReloadFailed", err?.message || err), true);
  }
}

async function copyOptimized() {
  const text = state.optimized.trim();
  if (!text) return;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      throw new Error("clipboard unavailable");
    }
    showToast(t(state.lang, "toastCopied"));
  } catch {
    try {
      if (state.showDiff) {
        state.showDiff = false;
        renderOutputArea();
      }
      els.optimizedOutput.select();
      document.execCommand("copy");
      showToast(t(state.lang, "toastCopied"));
    } catch {
      showToast(t(state.lang, "toastCopyFailed"), true);
    }
  }
}

async function sendToConversation() {
  const text = state.optimized.trim();
  if (!text || !state.canSendMessage) return;
  try {
    await app.sendMessage({
      role: "user",
      content: [{ type: "text", text }],
    });
    showToast(t(state.lang, "toastSent"));
  } catch (err) {
    showToast(t(state.lang, "toastSendFailed", err?.message || err), true);
  }
}

els.btnLangToggle.addEventListener("click", () => {
  if (state.busy) return;
  state.lang = state.lang === "en" ? "zh" : "en";
  if (isFourSentenceMode() && state.lastMeta?.isLivePreview) {
    syncFourSentenceLivePreview({ forceOutput: true });
  }
  scheduleSave();
  render();
  showToast(t(state.lang, "toastLangSwitched"));
});

els.providerSelect.addEventListener("change", (e) => {
  state.provider = e.target.value;
  const prov = getCurrentProviderObj();
  if (prov && Array.isArray(prov.models) && prov.models.length) {
    state.models = prov.models;
    if (!state.models.some((m) => m.id === state.model)) {
      state.model = state.models[0].id;
    }
  }
  scheduleSave();
  render({ preserveFourSentenceFocus: true });
});

els.modelSelect.addEventListener("change", (e) => {
  state.model = e.target.value;
  scheduleSave();
  render({ preserveFourSentenceFocus: true });
});

els.modeRow.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-mode]");
  if (!btn || state.busy) return;
  const nextMode = btn.dataset.mode;
  if (nextMode === state.mode) return;

  const wasFourSentence = isFourSentenceMode();
  const willBeFourSentence = nextMode === FOUR_SENTENCE_MODE_ID;

  if (!wasFourSentence && willBeFourSentence) {
    state.stashedNormal = {
      optimized: state.optimized,
      lastMeta: state.lastMeta,
      diffBase: state.diffBase,
      diffBaseLabel: state.diffBaseLabel,
      showDiff: state.showDiff,
    };
    state.mode = nextMode;
    syncFourSentenceLivePreview({ forceOutput: true });
  } else if (wasFourSentence && !willBeFourSentence) {
    state.mode = nextMode;
    if (state.stashedNormal) {
      state.optimized = state.stashedNormal.optimized;
      state.lastMeta = state.stashedNormal.lastMeta;
      state.diffBase = state.stashedNormal.diffBase;
      state.diffBaseLabel = state.stashedNormal.diffBaseLabel;
      state.showDiff = state.stashedNormal.showDiff;
      state.stashedNormal = null;
    } else if (state.lastMeta?.isLivePreview) {
      state.optimized = "";
      state.lastMeta = null;
      state.diffBase = "";
      state.diffBaseLabel = "原草稿";
      state.showDiff = false;
    }
  } else {
    state.mode = nextMode;
  }

  scheduleSave();
  render();
});

els.btnRefreshModes.addEventListener("click", reloadCustomModes);

els.chkClarify.addEventListener("change", (e) => {
  state.clarifyEnabled = e.target.checked;
  if (!state.clarifyEnabled && state.clarifyQuestions.length) {
    clearClarifyState();
  }
  render();
});

els.draftInput.addEventListener("input", (e) => {
  state.draft = e.target.value;
  els.draftCount.textContent = t(state.lang, "charCount", state.draft.trim().length);
  els.btnOptimize.disabled = state.busy || !state.draft.trim();
  els.btnClearDraft.disabled = state.busy || !state.draft.trim();
  scheduleSave();
});

els.draftInput.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !state.busy && state.draft.trim()) {
    e.preventDefault();
    if (state.clarifyEnabled) {
      requestClarify();
    } else {
      optimizePrompt({ isRefine: false });
    }
  }
});

els.fourSentenceCard.addEventListener("input", (e) => {
  const fieldEl = e.target?.closest?.("[data-fs-field]");
  if (!fieldEl || state.busy) return;
  const key = fieldEl.dataset.fsField;
  if (!(key in state.fourSentence)) return;
  state.fourSentence = {
    ...state.fourSentence,
    [key]: fieldEl.value,
  };
  syncFourSentenceLivePreview({ forceOutput: true });
  updateFourSentenceControlsInPlace();
  renderMetaPills();
  renderOutputArea();
  scheduleSave();
});

els.fourSentenceCard.addEventListener("change", (e) => {
  if (e.target && e.target.id === "chkAntiPitfall" && !state.busy) {
    state.fourSentence = {
      ...state.fourSentence,
      antiPitfall: Boolean(e.target.checked),
    };
    syncFourSentenceLivePreview({ forceOutput: true });
    updateFourSentenceControlsInPlace();
    renderMetaPills();
    renderOutputArea();
    scheduleSave();
  }
});

els.fourSentenceCard.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !state.busy) {
    e.preventDefault();
    optimizeFromFourSentence();
  }
});

els.fourSentenceCard.addEventListener("click", (e) => {
  if (state.busy) return;
  if (e.target.closest("#btnFsOptimize")) {
    optimizeFromFourSentence();
    return;
  }
  if (e.target.closest("#btnFsFillExample")) {
    state.fourSentence = createExampleFourSentenceState(state.fourSentence.antiPitfall, state.lang);
    syncFourSentenceLivePreview({ forceOutput: true });
    scheduleSave();
    render();
    showToast(t(state.lang, "toastExampleFilled"));
    return;
  }
  if (e.target.closest("#btnFsClear")) {
    state.fourSentence = {
      ...createEmptyFourSentenceState(),
      antiPitfall: state.fourSentence.antiPitfall,
    };
    syncFourSentenceLivePreview({ forceOutput: true });
    scheduleSave();
    render();
    showToast(t(state.lang, "toastFourSentenceCleared"));
  }
});

els.clarifySection.addEventListener("click", (e) => {
  if (state.busy) return;
  const optBtn = e.target.closest("[data-clarify-q][data-clarify-opt]");
  if (optBtn) {
    const qId = optBtn.dataset.clarifyQ;
    const optId = optBtn.dataset.clarifyOpt;
    state.clarifySelections = toggleClarifyOption(
      state.clarifyQuestions,
      state.clarifySelections,
      qId,
      optId,
    );
    renderClarifyPanel();
    return;
  }

  if (e.target.closest("#btnClarifyGenerate")) {
    if (!hasAnyClarifySelection(state.clarifySelections, state.clarifyExtraNote)) {
      showToast(t(state.lang, "toastClarifyNeedSelection"), true);
      return;
    }
    const { answers, extraNote } = collectClarifyAnswers(
      state.clarifyQuestions,
      state.clarifySelections,
      state.clarifyExtraNote,
    );
    optimizePrompt({
      isRefine: false,
      clarifyAnswers: answers,
      clarifyExtraNote: extraNote,
    });
    return;
  }

  if (e.target.closest("#btnClarifyCancel")) {
    clearClarifyState();
    renderClarifyPanel();
    showToast(t(state.lang, "toastClarifyCancelled"));
  }
});

els.clarifySection.addEventListener("input", (e) => {
  if (e.target && e.target.id === "clarifyExtraInput") {
    state.clarifyExtraNote = e.target.value;
    const genBtn = els.clarifySection.querySelector("#btnClarifyGenerate");
    if (genBtn) {
      genBtn.disabled =
        state.busy || !hasAnyClarifySelection(state.clarifySelections, state.clarifyExtraNote);
    }
  }
});

els.optimizedOutput.addEventListener("input", (e) => {
  state.optimized = e.target.value;
  if (state.lastMeta?.isLivePreview) {
    state.lastMeta = {
      ...state.lastMeta,
      placeholderClean: !hasPlaceholderPattern(state.optimized),
    };
  }
  renderMetaPills();
  renderOutputArea();
  scheduleSave();
});

els.btnToggleDiff.addEventListener("click", () => {
  if (!state.optimized.trim() || state.busy) return;
  state.showDiff = !state.showDiff;
  renderOutputArea();
});

els.btnOptimize.addEventListener("click", () => {
  if (state.clarifyEnabled) {
    requestClarify();
  } else {
    optimizePrompt({ isRefine: false });
  }
});
els.btnRefine.addEventListener("click", () => {
  const overrideDraft = isFourSentenceMode()
    ? buildFourSentencePrompt(state.fourSentence, { lang: state.lang }) || state.optimized
    : null;
  optimizePrompt({ isRefine: true, overrideDraft });
});
els.btnCopy.addEventListener("click", copyOptimized);
els.btnSend.addEventListener("click", sendToConversation);

els.btnClearDraft.addEventListener("click", () => {
  state.draft = "";
  clearClarifyState();
  scheduleSave();
  render();
  els.draftInput.focus();
});

els.btnClearHistory.addEventListener("click", async () => {
  try {
    const res = await callTool("app_clear_history", {});
    if (res?.structuredContent) applyServerState(res.structuredContent);
    showToast(t(state.lang, "toastHistoryCleared"));
    render();
  } catch (err) {
    showToast(t(state.lang, "toastHistoryClearFailed", err?.message || err), true);
  }
});

els.historyList.addEventListener("click", (e) => {
  const item = e.target.closest("[data-history-idx]");
  if (!item || state.busy) return;
  const idx = Number(item.dataset.historyIdx);
  const entry = state.history[idx];
  if (!entry) return;
  if (!isFourSentenceMode()) {
    state.draft = entry.draft || "";
  }
  state.optimized = entry.optimized || "";
  state.diffBase = entry.diffBase || entry.draft || "";
  state.diffBaseLabel = entry.diffBaseLabel || "原草稿";
  state.lastMeta = {
    model: entry.model,
    mode: entry.mode,
    modeLabel: entry.modeLabel,
    durationSeconds: entry.durationSeconds,
    placeholderClean: entry.placeholderClean,
    diffBase: state.diffBase,
    diffBaseLabel: state.diffBaseLabel,
    usedClarify: Boolean(entry.usedClarify),
    createdAt: entry.createdAt,
  };
  state.showDiff = false;
  clearClarifyState();
  scheduleSave();
  render();
  showToast(t(state.lang, "toastHistoryLoaded"));
});

// Register handlers BEFORE connect()
app.ontoolresult = (result) => {
  if (result?.structuredContent) {
    applyServerState(result.structuredContent);
    render();
    if (
      result.structuredContent.autoRun &&
      !isFourSentenceMode() &&
      state.draft.trim() &&
      !state.busy
    ) {
      optimizePrompt({ isRefine: false });
    }
  }
};

app.onhostcontextchanged = (ctx) => {
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

async function boot() {
  render();
  const isEmbeddedFrame = window.parent && window.parent !== window;

  if (!isEmbeddedFrame) {
    state.transport = "web";
    state.canSendMessage = false;
    const res = await callTool("app_get_state", {});
    if (res?.structuredContent) applyServerState(res.structuredContent);
    render();
    return;
  }

  try {
    await Promise.race([
      app.connect(),
      new Promise((_, reject) => setTimeout(() => reject(new Error("mcp connect timeout")), 4000)),
    ]);
    state.transport = "mcp";
    const ctx = app.getHostContext();
    if (ctx?.theme) applyDocumentTheme(ctx.theme);
    if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);

    const caps = app.getHostCapabilities();
    state.canSendMessage = Boolean(caps?.message);

    if (!state.history.length && !state.draft && !state.optimized) {
      const res = await callTool("app_get_state", {});
      if (res?.structuredContent) applyServerState(res.structuredContent);
    }
    render();
  } catch {
    state.transport = "web";
    state.canSendMessage = false;
    const res = await callTool("app_get_state", {});
    if (res?.structuredContent) applyServerState(res.structuredContent);
    render();
  }
}

boot().catch((err) => {
  showToast(t(state.lang, "toastInitFailed", err?.message || err), true);
});
