import type { RateReply, RateRequest } from "../shared/messages.ts";
import { DEFAULT_BASE_URL } from "../shared/llm.ts";
import { TOPICS, type Choice } from "./topics.ts";
import { buildWordLists } from "./words.ts";

const form = document.querySelector<HTMLFormElement>("#form")!;
const topicList = document.querySelector<HTMLElement>("#topics")!;
const status = document.querySelector<HTMLElement>("#status")!;
const testButton = document.querySelector<HTMLButtonElement>("#test")!;

function addTopic(name: string, saved: Choice): void {
  const label = document.createElement("label");
  const select = document.createElement("select");
  select.name = name;
  select.append(
    new Option("Neutral", "neutral"),
    new Option("Like", "like"),
    new Option("Dislike", "dislike"),
  );
  select.value = saved;
  label.append(name, " ", select);
  topicList.append(label);
}

// Chrome must grant access to a site before the extension can call it.
async function allowSite(baseUrl: string): Promise<boolean> {
  const { protocol, hostname } = new URL(baseUrl);
  try {
    return await chrome.permissions.request({
      origins: [`${protocol}//${hostname}/*`],
    });
  } catch {
    return false;
  }
}

async function load(): Promise<void> {
  const saved = await chrome.storage.local.get([
    "choices",
    "moreLikes",
    "moreDislikes",
    "interests",
    "baseUrl",
    "apiKey",
    "model",
  ]);
  const choices = (saved.choices ?? {}) as Record<string, Choice>;
  for (const name of Object.keys(TOPICS)) {
    addTopic(name, choices[name] ?? "neutral");
  }
  form.moreLikes.value = saved.moreLikes ?? "";
  form.moreDislikes.value = saved.moreDislikes ?? "";
  form.interests.value = saved.interests ?? "";
  form.baseUrl.value = saved.baseUrl || DEFAULT_BASE_URL;
  form.apiKey.value = saved.apiKey ?? "";
  form.model.value = saved.model ?? "";
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const choices: Record<string, Choice> = {};
  for (const select of topicList.querySelectorAll("select")) {
    choices[select.name] = select.value as Choice;
  }
  const { likes, dislikes } = buildWordLists(
    choices,
    form.moreLikes.value,
    form.moreDislikes.value,
  );

  if (likes.length === 0) {
    status.textContent = "Choose or type at least one thing you like.";
    return;
  }

  // Keep this before any other await: Chrome only shows its prompt right after a click.
  const baseUrl = (form.baseUrl.value.trim() || DEFAULT_BASE_URL).replace(
    /\/+$/,
    "",
  );
  if (!(await allowSite(baseUrl))) {
    status.textContent =
      "Not saved. Allow access to the base URL. It must be https, or localhost.";
    return;
  }

  await chrome.storage.local.set({
    choices,
    moreLikes: form.moreLikes.value,
    moreDislikes: form.moreDislikes.value,
    likes,
    dislikes,
    interests: form.interests.value.trim(),
    baseUrl,
    apiKey: form.apiKey.value.trim(),
    model: form.model.value.trim(),
  });
  status.textContent = "Saved.";
});

// Tests the saved settings, so save first.
testButton.addEventListener("click", async () => {
  testButton.disabled = true;
  status.textContent = "Asking the model…";
  const request: RateRequest = {
    type: "rateVideos",
    videos: [{ id: "test", title: "You WON'T BELIEVE what Postgres can do" }],
  };
  try {
    const reply: RateReply = await chrome.runtime.sendMessage(request);
    const rating = reply.ok ? reply.ratings.test : undefined;
    status.textContent = !reply.ok
      ? reply.error
      : rating
        ? `${rating.score}/10: ${rating.reason}`
        : "The model did not return a score.";
  } catch {
    status.textContent =
      "The background worker did not answer. Reload the extension.";
  }
  testButton.disabled = false;
});

load();
