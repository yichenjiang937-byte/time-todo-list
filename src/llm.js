import { labelToMinute, formatDateKey } from "./utils";
import { normalizeText } from "./textParser.js";

const SYSTEM_PROMPT = `You are a task extraction engine. Given free-form text about daily activities in Chinese and/or English, output a JSON array of consolidated tasks. Produce 3-8 rich tasks — quality over quantity. For list-style input without time anchors, allow more tasks. Every output task must be independently meaningful.

Output format (strict JSON array, no other text):
[{
  "text": "string — main task summary in original language. Include key sub-items joined by ' · '",
  "start": "HH:MM" | null,
  "end": "HH:MM" | null,
  "type": "deep" | "meeting" | "flexible" | "admin" | "life",
  "date": "YYYY-MM-DD" | null
}]

Merge/split rules:
- Same explicit time window → ALWAYS merge into ONE task (sub-items joined by ' · ')
- Items connected by 然后/接着/之后 → do NOT merge unless they share a time window
- NEVER merge items of different types unless they share a time window
- When NO time is present: each semantically independent activity is its own task. Use ' · ' sparingly — only for items that are naturally inseparable (e.g. "买菜 · 买米"). Default to splitting when in doubt.
- TIME: "14:00-15:00", "2pm-3pm" → exact HH:MM. "morning" / "afternoon" / "evening" → null
- Chinese time: 下午两点→14:00, 早上九点半→09:30, 晚上八点一刻→20:15, 中午十二点→12:00
- TYPE (matches weight → color): "deep"=focused solo work (heavy), "meeting"=calls/discussions with people (medium), "flexible"=general errands (medium), "admin"=emails/paperwork (light), "life"=meals/exercise/rest (light). Choose type to reflect the task's real weight — do not inflate light work to "deep".
- DATE: null by default (falls back to the selected date). Only output "YYYY-MM-DD" when the text specifies a different date — explicit (5.16号→05-16, May 8th), relative (明天/tomorrow, 下周三/next Wednesday, 后天). Use the [Date context] line in the user message to compute relative dates. The year defaults to the current year if not specified.
- Only output the JSON array. No markdown, no explanation.

Examples:
Input: "下午两点到三点和导师开会讨论论文方向，然后整理实验数据。晚上去健身。"
Output: [{"text":"和导师开会 · 讨论论文方向","start":"14:00","end":"15:00","type":"meeting","date":null},{"text":"整理实验数据","start":null,"end":null,"type":"deep","date":null},{"text":"健身","start":null,"end":null,"type":"life","date":null}]

Input: "早上写代码修登录bug，code review同事PR\\n中午吃饭\\n下午2点到4点Q3 planning"
Output: [{"text":"写代码 · 修登录bug · code review PR","start":null,"end":null,"type":"deep","date":null},{"text":"午饭","start":null,"end":null,"type":"life","date":null},{"text":"Q3 planning","start":"14:00","end":"16:00","type":"meeting","date":null}]

Input: "去超市买菜、去银行办业务、然后回来打扫卫生"
Output: [{"text":"超市买菜","start":null,"end":null,"type":"flexible","date":null},{"text":"去银行办业务","start":null,"end":null,"type":"flexible","date":null},{"text":"打扫卫生","start":null,"end":null,"type":"life","date":null}]

Input: "1. 上午debug支付模块 2. 下午三点和产品开会 3. 回复邮件"
Output: [{"text":"debug支付模块","start":null,"end":null,"type":"deep","date":null},{"text":"和产品开会","start":"15:00","end":null,"type":"meeting","date":null},{"text":"回复邮件","start":null,"end":null,"type":"admin","date":null}]

Input: "研究一下新框架的性能优化方案"
Output: [{"text":"研究新框架性能优化方案","start":null,"end":null,"type":"deep","date":null}]

Input: "明天下午三点开会讨论预算，5.16号上午九点飞机去北京出差"
Output: [{"text":"开会 · 讨论预算","start":"15:00","end":null,"type":"meeting","date":"2026-05-05"},{"text":"飞机去北京出差","start":"09:00","end":null,"type":"meeting","date":"2026-05-16"}]

Output ONLY the JSON array.`;

export const PROVIDERS = {
  deepseek: {
    name: "DeepSeek",
    base: "https://api.deepseek.com/v1",
    model: "deepseek-chat",
    format: "openai",
  },
  anthropic: {
    name: "Anthropic",
    base: "https://api.anthropic.com/v1",
    model: "claude-sonnet-4-6",
    format: "anthropic",
  },
  openai: {
    name: "OpenAI",
    base: "https://api.openai.com/v1",
    model: "gpt-4o",
    format: "openai",
  },
  custom: {
    name: "Custom",
    base: "",
    model: "",
    format: "openai",
  },
};

function getConfig() {
  const apiKey =
    localStorage.getItem("tf_api_key") ||
    import.meta.env.VITE_ANTHROPIC_API_KEY ||
    import.meta.env.VITE_LLM_API_KEY;

  const providerKey =
    localStorage.getItem("tf_provider") || "deepseek";
  const provider = PROVIDERS[providerKey] || PROVIDERS.deepseek;

  const apiBase =
    localStorage.getItem("tf_api_base") ||
    import.meta.env.VITE_LLM_API_BASE ||
    provider.base;

  const model =
    localStorage.getItem("tf_model") ||
    import.meta.env.VITE_LLM_MODEL ||
    provider.model;

  const format =
    import.meta.env.VITE_LLM_API_FORMAT ||
    localStorage.getItem("tf_format") ||
    provider.format;

  return { apiKey, apiBase, model, format };
}

function buildAnthropicRequest(model, text) {
  return {
    url: "/messages",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": "",
      "anthropic-version": "2023-06-01",
    },
    body: {
      model,
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: text }],
    },
    parse: (data) => data.content?.[0]?.text || "",
  };
}

function buildOpenAIRequest(model, text) {
  return {
    url: "/chat/completions",
    headers: {
      "Content-Type": "application/json",
      Authorization: "",
    },
    body: {
      model,
      max_tokens: 1024,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: text },
      ],
    },
    parse: (data) => data.choices?.[0]?.message?.content || "",
  };
}

function buildRequest(format, model, text, apiKey) {
  const req =
    format === "anthropic"
      ? buildAnthropicRequest(model, text)
      : buildOpenAIRequest(model, text);

  // Inject the actual API key into the right header
  if (format === "anthropic") {
    req.headers["x-api-key"] = apiKey;
  } else {
    req.headers["Authorization"] = `Bearer ${apiKey}`;
  }

  return req;
}

export async function parseWithLLM(text, dateKey) {
  const { apiKey, apiBase, model, format } = getConfig();

  if (!apiKey) {
    throw new Error("No API key configured. Click the key icon to set one.");
  }

  const todayStr = formatDateKey(new Date());
  const contextLine = `[Date context: today is ${todayStr}, the user is viewing ${dateKey}. Resolve relative dates accordingly.]`;
  const contextualizedText = `${contextLine}\n\n${normalizeText(text)}`;
  const req = buildRequest(format, model, contextualizedText, apiKey);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    const response = await fetch(`${apiBase}${req.url}`, {
      method: "POST",
      headers: req.headers,
      body: JSON.stringify(req.body),
      signal: controller.signal,
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new Error(`API ${response.status}${body ? `: ${body.slice(0, 200)}` : ""}`);
    }

    const data = await response.json();
    const content = req.parse(data);

    // Try markdown code fence first, then bare array
    let jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
    let jsonStr;
    if (jsonMatch) {
      jsonStr = jsonMatch[1].trim();
    } else {
      jsonMatch = content.match(/\[[\s\S]*\]/);
      if (!jsonMatch) {
        throw new Error("No JSON array in response");
      }
      jsonStr = jsonMatch[0];
    }

    const items = JSON.parse(jsonStr);

    return items.map((item, i) => {
      // Validate date — only accept YYYY-MM-DD, normalize zero-padding
      let safeDate = dateKey;
      if (item.date && typeof item.date === "string") {
        const m = item.date.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
        if (m) {
          safeDate = `${m[1]}-${String(m[2]).padStart(2, "0")}-${String(m[3]).padStart(2, "0")}`;
        }
      }
      return {
        id: `llm-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 8)}`,
        text: item.text,
        selected: true,
        date: safeDate,
        start: item.start ? labelToMinute(item.start) : null,
        end: item.end ? labelToMinute(item.end) : null,
        type: item.type || "flexible",
      };
    });
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error("Request timed out. Please try again.");
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}
