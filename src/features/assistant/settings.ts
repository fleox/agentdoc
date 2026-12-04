// Assistant settings (API key in the per-browser secrets, model and token
// budget in localStorage). Kept apart from ./runtime so Settings →
// Assistant does not load the AI tool catalog.

import { getSecret, setSecret } from "../../lib/runtimeConfig";

export const DEFAULT_MODEL = "claude-sonnet-5-5";

export interface AssistantSettings {
  apiKey: string;
  model: string;
  maxTokens: number;
}

const SETTINGS_KEY = "agentdoc.assistant";

export function loadSettings(): AssistantSettings {
  let stored: Partial<AssistantSettings> = {};
  try {
    stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") as Partial<AssistantSettings>;
  } catch {
    stored = {};
  }
  return { apiKey: getSecret("assistant:apiKey") ?? "", model: stored.model || DEFAULT_MODEL, maxTokens: stored.maxTokens || 4096 };
}

export function saveSettings(s: AssistantSettings): void {
  setSecret("assistant:apiKey", s.apiKey.trim() || null);
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ model: s.model, maxTokens: s.maxTokens }));
  } catch {
    // Not persisted.
  }
}
