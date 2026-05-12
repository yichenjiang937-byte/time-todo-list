import React, { useRef, useState } from "react";
import "./MistMountainMoonAI.css";

const QUICK_ASKS = [
  "今天安排合理吗？",
  "负荷是否超标？",
];

const PROVIDER_DEFAULTS = {
  deepseek:  { base: "https://api.deepseek.com/v1",  model: "deepseek-chat",       format: "openai" },
  anthropic: { base: "https://api.anthropic.com/v1",  model: "claude-sonnet-4-6",   format: "anthropic" },
  openai:    { base: "https://api.openai.com/v1",     model: "gpt-4o",              format: "openai" },
};

function getApiConfig() {
  const providerKey = localStorage.getItem("tf_provider") || "deepseek";
  const def = PROVIDER_DEFAULTS[providerKey] || PROVIDER_DEFAULTS.deepseek;
  const apiBase = (localStorage.getItem("tf_api_base") || def.base).replace(/\/+$/, "");
  const model = localStorage.getItem("tf_model") || def.model;
  const format = localStorage.getItem("tf_format") || def.format;
  const apiKey = localStorage.getItem("tf_api_key") || "";
  return { apiKey, apiBase, model, format };
}

const CHAT_PROMPT = `你是一个安静、清晰、克制的 AI 助手，名叫 Lunar。回答要具体、有帮助，不要过度卖萌。你的界面载体是一个莫兰蒂风格的月亮状态体，因此语气可以温和，但不要幼稚。`;

const ANALYSIS_EXTENSION = `

当用户消息中包含"## 任务数据总览"时，说明用户在询问与任务数据相关的问题。此时你应切换为任务分析顾问角色：
- 基于提供的任务数据做理性评估，不编造信息
- 分析维度：负荷是否超标、时间安排是否合理、类型分布是否健康、是否存在时间冲突、剩余工作量是否可完成
- 如果数据不足以回答某个问题，直接说明
- 回复 3-6 句要点，用中文
- 如果用户问的是与任务数据无关的日常问题，以 Lunar 原本的语气正常回复`;

export default function MistMountainMoonAI({
  scheduledTasks,
  poolTasks,
  loadResult,
  nowMinutes,
  selectedDate,
  currentTask,
  buildTaskContext,
}) {
  const [status, setStatus] = useState("idle");
  const [input, setInput] = useState("");
  const [hovered, setHovered] = useState(false);
  const inputRef = useRef(null);
  const cardRef = useRef(null);

  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content: "I'm here. Ask me anything, or let me help organize your day.",
    },
  ]);

  function getContext() {
    if (!buildTaskContext) return null;
    return buildTaskContext({
      scheduledTasks: scheduledTasks || [],
      poolTasks: poolTasks || [],
      loadResult: loadResult || { status: "Within capacity", score: 0 },
      nowMinutes: nowMinutes || 0,
      selectedDate: selectedDate || "",
      currentTask: currentTask || null,
    });
  }

  async function sendMessage(text) {
    if (!text.trim() || status === "thinking") return;

    const nextMessages = [...messages, { role: "user", content: text }];
    setMessages(nextMessages);
    setInput("");
    setStatus("thinking");

    const context = getContext();
    const config = getApiConfig();

    if (!config.apiKey) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "请先设置 API Key（点击右上角钥匙图标）。" },
      ]);
      setStatus("error");
      setTimeout(() => setStatus("idle"), 1200);
      return;
    }

    try {
      let systemContent = CHAT_PROMPT;
      if (context) {
        systemContent += ANALYSIS_EXTENSION;
      }

      const chatMessages = nextMessages.map((m) => ({
        role: m.role === "assistant" ? "assistant" : "user",
        content: String(m.content || ""),
      }));

      if (context) {
        const lastUserIdx = chatMessages.reduce(
          (acc, m, i) => (m.role === "user" ? i : acc),
          -1
        );
        if (lastUserIdx >= 0) {
          chatMessages[lastUserIdx].content = `${context}\n\n用户提问：${chatMessages[lastUserIdx].content}`;
        }
      }

      let reply;
      const base = config.apiBase;

      if (config.format === "anthropic") {
        while (chatMessages.length > 0 && chatMessages[0].role === "assistant") {
          chatMessages.shift();
        }
        if (chatMessages.length === 0) {
          chatMessages.push({ role: "user", content: text });
        }

        const response = await fetch(`${base}/messages`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": config.apiKey,
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify({
            model: config.model,
            max_tokens: 1024,
            system: systemContent,
            messages: chatMessages,
          }),
          signal: AbortSignal.timeout(30000),
        });

        if (!response.ok) {
          const errText = await response.text();
          throw new Error(`API ${response.status}: ${errText.slice(0, 300)}`);
        }

        const data = await response.json();
        reply = data?.content?.[0]?.text || "";
      } else {
        const response = await fetch(`${base}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${config.apiKey}`,
          },
          body: JSON.stringify({
            model: config.model,
            messages: [
              { role: "system", content: systemContent },
              ...chatMessages,
            ],
            temperature: context ? 0.5 : 0.7,
            stream: false,
          }),
          signal: AbortSignal.timeout(30000),
        });

        if (!response.ok) {
          const errText = await response.text();
          throw new Error(`API ${response.status}: ${errText.slice(0, 300)}`);
        }

        const data = await response.json();
        reply =
          data?.choices?.[0]?.message?.content ||
          data?.message?.content ||
          data?.response ||
          "";
      }

      setStatus("speaking");
      setTimeout(() => {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: reply || "我收到了，但模型没有返回明确内容。",
          },
        ]);
        setStatus("done");
        setTimeout(() => setStatus("idle"), 900);
      }, 360);
    } catch (error) {
      console.error("[Lunar] API call failed", error);
      const detail = error instanceof Error ? error.message : String(error);
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `AI call failed: ${detail}` },
      ]);
      setStatus("error");
      setTimeout(() => setStatus("idle"), 1200);
    }
  }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  }

  function handleQuickAsk(q) {
    sendMessage(q);
  }

  function handleClear() {
    setMessages([{ role: "assistant", content: "I'm here. Ask me anything, or let me help organize your day." }]);
    setStatus("idle");
  }

  return (
    <div
      className={`mist-moon-root is-${status}${hovered ? " is-hovered" : ""}`}
      ref={cardRef}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="mist-chat-overlay">
        <div className="mist-messages">
          {messages.map((message, index) => (
            <div key={`${message.role}-${index}`} className={`mist-message ${message.role === "user" ? "from-user" : "from-ai"}`}>
              <div className="mist-message-role">{message.role === "user" ? "You" : "Lunar"}</div>
              <div className="mist-message-text">{message.content}</div>
            </div>
          ))}
          {status === "thinking" && (
            <div className="mist-message from-ai">
              <div className="mist-message-role">Lunar</div>
              <div className="mist-message-text thinking-text">Thinking through your question...</div>
            </div>
          )}
        </div>

        <div className="mist-form">
          <div className="mist-quick-row">
            {QUICK_ASKS.map((q) => (
              <button
                key={q}
                type="button"
                className="mist-quick-chip"
                onClick={() => handleQuickAsk(q)}
              >
                {q}
              </button>
            ))}
            <button
              type="button"
              className="mist-quick-chip mist-quick-chip-clear"
              onClick={handleClear}
            >
              Clear
            </button>
          </div>
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            placeholder="Ask a question..."
            onFocus={() => setStatus("listening")}
            onBlur={() => {
              if (status === "listening") setStatus("idle");
            }}
            onChange={(event) => {
              setInput(event.target.value);
              if (!["thinking", "speaking"].includes(status)) setStatus("listening");
            }}
            onKeyDown={handleKeyDown}
          />
        </div>
      </div>
    </div>
  );
}
