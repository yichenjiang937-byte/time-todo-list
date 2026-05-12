import { useState } from "react";
import { minuteToLabel } from "../utils";
import { PROVIDERS } from "../llm";
import { buildTaskContext } from "../analysisContext";
import MistMountainMoonAI from "./MistMountainMoonAI/MistMountainMoonAI";

function KeyIcon({ active }) {
  return (
    <svg
      className={`key-icon ${active ? "key-icon-active" : ""}`}
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="7.5" cy="7.5" r="3.8" />
      <line x1="7.5" y1="11.3" x2="7.5" y2="19.5" />
      <line x1="7.5" y1="15" x2="11" y2="15" />
      <line x1="11" y1="15" x2="11" y2="16.8" />
      <line x1="7.5" y1="18" x2="9.5" y2="18" />
    </svg>
  );
}

export default function RightColumn({
  aiInput,
  setAiInput,
  aiTags,
  aiLoading,
  aiError,
  apiKey,
  setApiKey,
  handleAiGenerate,
  toggleTag,
  mergeSelectedTags,
  transferSelectedTags,
  scheduledTasks,
  poolTasks,
  loadResult,
  nowMinutes,
  selectedDate,
  currentTask,
}) {
  const [keyOpen, setKeyOpen] = useState(false);
  const [keyDraft, setKeyDraft] = useState("");
  const [providerKey, setProviderKey] = useState(
    () => localStorage.getItem("tf_provider") || "deepseek"
  );
  const [modelDraft, setModelDraft] = useState(
    () => localStorage.getItem("tf_model") || PROVIDERS.deepseek.model
  );

  function handleSaveKey() {
    const trimmed = keyDraft.trim();
    if (trimmed) {
      localStorage.setItem("tf_api_key", trimmed);
      setApiKey(trimmed);
    } else {
      localStorage.removeItem("tf_api_key");
      setApiKey("");
    }
    localStorage.setItem("tf_provider", providerKey);
    localStorage.setItem("tf_model", modelDraft.trim() || PROVIDERS[providerKey]?.model || "");
    const prov = PROVIDERS[providerKey];
    if (prov) {
      localStorage.setItem("tf_api_base", prov.base);
      localStorage.setItem("tf_format", prov.format);
    }
    setKeyDraft("");
    setKeyOpen(false);
  }

  function handleClearKey() {
    localStorage.removeItem("tf_api_key");
    localStorage.removeItem("tf_provider");
    localStorage.removeItem("tf_model");
    localStorage.removeItem("tf_api_base");
    localStorage.removeItem("tf_format");
    setApiKey("");
    setProviderKey("deepseek");
    setModelDraft(PROVIDERS.deepseek.model);
    setKeyOpen(false);
  }

  function handleProviderChange(key) {
    setProviderKey(key);
    const prov = PROVIDERS[key];
    if (prov && prov.model) {
      setModelDraft(prov.model);
    }
  }

  const hasKey = !!apiKey;

  return (
    <aside className="right-column">
      <section className="panel ai-panel">
        <div className="ai-panel-header">
          <div className="section-title">AI input</div>
          <button
            className={`key-trigger ${hasKey ? "has-key" : ""}`}
            onClick={() => setKeyOpen((v) => !v)}
            title={hasKey ? "API key configured" : "Set API key"}
          >
            <KeyIcon active={hasKey} />
          </button>
        </div>

        {keyOpen && (
          <div className="key-form">
            <div className="key-form-row">
              <label className="key-label">Provider</label>
              <select
                className="key-select"
                value={providerKey}
                onChange={(e) => handleProviderChange(e.target.value)}
              >
                {Object.entries(PROVIDERS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="key-form-row">
              <label className="key-label">Model</label>
              <input
                className="key-input"
                type="text"
                value={modelDraft}
                onChange={(e) => setModelDraft(e.target.value)}
                placeholder="Model name"
              />
            </div>
            <div className="key-form-row">
              <label className="key-label">API Key</label>
              <input
                className="key-input"
                type="password"
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                placeholder={hasKey ? "Replace key..." : "Paste your API key"}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSaveKey();
                  if (e.key === "Escape") setKeyOpen(false);
                }}
              />
            </div>
            <div className="key-form-actions">
              <button
                className="btn primary"
                style={{ fontSize: 11, padding: "5px 12px" }}
                onClick={handleSaveKey}
              >
                Save
              </button>
              {hasKey && (
                <button
                  className="btn"
                  style={{ fontSize: 11, padding: "5px 10px" }}
                  onClick={handleClearKey}
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        )}

        <textarea
          className="ai-textarea"
          value={aiInput}
          onChange={(e) => setAiInput(e.target.value)}
          placeholder="Paste abstract descriptions, notes, or schedule text..."
        />
        {!hasKey && !keyOpen && (
          <div className="key-hint">
            No API key set — using basic text split.{" "}
            <button className="key-hint-btn" onClick={() => setKeyOpen(true)}>
              Set key
            </button>
          </div>
        )}
        {aiError && <div className="ai-error">{aiError}</div>}
        <div className="button-row compact-gap">
          <button
            className="btn primary full-btn"
            onClick={handleAiGenerate}
            disabled={aiLoading}
          >
            {aiLoading ? (
              <span className="ai-loading-text">
                Thinking<span className="ai-ink-dot" /><span className="ai-ink-dot" /><span className="ai-ink-dot" />
              </span>
            ) : (
              "Generate tags"
            )}
          </button>
          <button className="btn full-btn" onClick={mergeSelectedTags}>
            Merge selected
          </button>
        </div>
      </section>

      <section className="panel ai-panel">
        <div className="section-title">Tag output</div>
        <div className="tag-list">
          {aiTags.length ? (
            aiTags.map((tag, i) => (
              <button
                key={tag.id}
                className={`tag-chip tag-chip-enter ${tag.selected ? "tag-chip-active" : ""}`}
                style={{ animationDelay: `${i * 0.05}s` }}
                onClick={() => toggleTag(tag.id)}
              >
                <span>{tag.text}</span>
                {tag.start != null && tag.end != null ? (
                  <span className="tag-time">
                    {minuteToLabel(tag.start)}-{minuteToLabel(tag.end)}
                  </span>
                ) : null}
              </button>
            ))
          ) : (
            <div className="empty-text">
              Waiting for inspiration. Paste your notes above and generate.
            </div>
          )}
        </div>

        <button
          className="btn primary full-btn top-gap"
          onClick={transferSelectedTags}
        >
          Transfer selected to tasks
        </button>
      </section>

      <MistMountainMoonAI
        scheduledTasks={scheduledTasks}
        poolTasks={poolTasks}
        loadResult={loadResult}
        nowMinutes={nowMinutes}
        selectedDate={selectedDate}
        currentTask={currentTask}
        buildTaskContext={buildTaskContext}
      />
    </aside>
  );
}
