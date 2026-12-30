import { TOPICS, type Choice } from "./topics.ts";
import { buildWordLists } from "./words.ts";

const form = document.querySelector<HTMLFormElement>("#form")!;
const topicList = document.querySelector<HTMLElement>("#topics")!;
const status = document.querySelector<HTMLElement>("#status")!;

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

async function load(): Promise<void> {
  const saved = await chrome.storage.local.get([
    "choices",
    "moreLikes",
    "moreDislikes",
  ]);
  const choices = (saved.choices ?? {}) as Record<string, Choice>;
  for (const name of Object.keys(TOPICS)) {
    addTopic(name, choices[name] ?? "neutral");
  }
  form.moreLikes.value = saved.moreLikes ?? "";
  form.moreDislikes.value = saved.moreDislikes ?? "";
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
  await chrome.storage.local.set({
    choices,
    moreLikes: form.moreLikes.value,
    moreDislikes: form.moreDislikes.value,
    likes,
    dislikes,
  });
  status.textContent = "Saved. Reload YouTube to use your changes.";
});

load();
