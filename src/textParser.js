// ── Text normalization for LLM input preprocessing ──

const FULLWIDTH_MAP = {
  "０": "0",
  "１": "1",
  "２": "2",
  "３": "3",
  "４": "4",
  "５": "5",
  "６": "6",
  "７": "7",
  "８": "8",
  "９": "9",
  "：": ":",
  "（": "(",
  "）": ")",
  "［": "[",
  "］": "]",
  "，": ",",
  "；": ";",
  "。": ".",
  "！": "!",
  "？": "?",
};

export function normalizeText(text) {
  let t = text;
  for (const [fw, hw] of Object.entries(FULLWIDTH_MAP)) {
    t = t.replaceAll(fw, hw);
  }
  // Chinese time connectors → standard dash (keeps surrounding spaces)
  t = t.replace(/\s*[到至－～~——－\-]\s*/g, " - ");
  // Collapse multiple spaces but preserve newlines
  t = t.replace(/[ \t]+/g, " ");
  t = t.replace(/\n{3,}/g, "\n\n");
  // Remove zero-width and invisible chars
  t = t.replace(/[​‌‍﻿]/g, "");
  return t.trim();
}
