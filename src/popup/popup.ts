import { DEFAULT_DAILY_LIMIT, usageText, type Usage } from "../shared/cache.ts";

const enabled = document.querySelector<HTMLInputElement>("#enabled")!;
const usageLine = document.querySelector<HTMLElement>("#usage")!;
const rescore = document.querySelector<HTMLButtonElement>("#rescore")!;
const settingsButton = document.querySelector<HTMLButtonElement>("#settings")!;
const status = document.querySelector<HTMLElement>("#status")!;

async function load(): Promise<void> {
  const saved = await chrome.storage.local.get<{
    enabled?: boolean;
    usage?: Usage;
    dailyLimit?: number;
  }>(["enabled", "usage", "dailyLimit"]);
  enabled.checked = saved.enabled ?? true;
  usageLine.textContent = usageText(
    saved.usage,
    saved.dailyLimit || DEFAULT_DAILY_LIMIT,
  );
}

enabled.addEventListener("change", () => {
  chrome.storage.local.set({ enabled: enabled.checked });
});

// content.ts listens for this key: it asks again, after an error or a paused budget.
rescore.addEventListener("click", async () => {
  await chrome.storage.local.set({ rescore: Date.now() });
  status.textContent = "Asking again. Saved scores are reused.";
});

settingsButton.addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

load();
