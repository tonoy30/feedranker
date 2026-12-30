# Feed Ranker

A Chrome extension (Manifest V3) that scores the videos in your YouTube feed against your own interests, so you can skip clickbait and find videos worth watching.

Each video card gets a small score bubble in its top-left corner:

| Bubble | Meaning |
| --- | --- |
| `~5` (gray) | Instant keyword guess, from your likes and dislikes |
| `7.5` (green / amber / red) | AI score from the title. Hover for the reason |
| `✓ 7.8` / `✗ 3.1` | Transcript check: the video delivers / doesn't deliver what its title promises |
| `★` | A channel you trust. Not scored |
| `…` | A transcript check is running |

## Features

- **AI scoring of the feed.** On the home page and subscriptions, titles on screen (or up to 1000px below it) are rated in batches of up to 20 per request. Other pages show the keyword guess.
- **Transcript checks.** Click any bubble to have the AI read the video's transcript and judge interest, whether it delivers what the title promises, and substance versus filler. Only on click, since each check costs one request and takes 10–20 seconds.
- **Score cache.** AI scores and transcript checks are saved for 14 days. Changing your interests or model rescores the feed.
- **Daily request budget.** Requests are counted per UTC day (default limit 50, OpenRouter's free tier). Automatic scoring pauses when 10 are left, so you can still check transcripts.
- **Dim or hide low scores.** Cards below a threshold you choose are dimmed (they come back on hover) or hidden.
- **Channel rules.** Always show (trusted, never scored) or always hide specific channels, by name or `@handle`.
- **Toolbar popup.** On/off switch, today's request count, a rescore button and a link to the settings.
- **Any OpenAI-compatible API.** Works with [OpenRouter](https://openrouter.ai) by default; set another base URL for other providers or a local server.

## Install

Requirements: Node.js 22.18 or later (the tests run TypeScript directly), and Chrome, Brave or another Chromium browser.

```sh
npm install
npm run build
```

Then load the extension:

1. Open `chrome://extensions` (or `brave://extensions`).
2. Turn on **Developer mode**.
3. Click **Load unpacked** and choose the `dist` folder.

## Setup

Open the extension's settings (click the toolbar icon, then **Settings**):

1. **Your interests.** Pick topics you like or dislike and add your own keywords. These drive the gray keyword guess.
2. **Describe your interests for the AI.** A few sentences about what you want to watch and what you don't. This is what the AI scores against.
3. **AI connection.** Enter an API key. The base URL defaults to `https://openrouter.ai/api/v1` and the model to `openrouter/free`. Other base URLs must be https (or localhost); Chrome asks for access to the site when you save.
4. Click **Save**, then **Test the AI** to check the connection.

## Development

| Command | What it does |
| --- | --- |
| `npm run build` | Bundle everything into `dist/` with esbuild |
| `npm run dev` | Rebuild on every change |
| `npm run typecheck` | Type-check with `tsc` |
| `npm test` | Run the unit tests with Node's built-in test runner |

After a rebuild, reload the extension in `chrome://extensions` and then reload the YouTube tab: open tabs keep running the old content script.

**Logs.** The content script logs to the YouTube tab's DevTools console (filter by `Feed Ranker`). The background script has its own console: `chrome://extensions` → Feed Ranker → **service worker**.

## How it works

```
content.ts ── ratings.ts (batches, one request at a time) ──▶ background.ts ──▶ llm.ts ──▶ AI API
    │                                                             │
    └─ click on a bubble ──▶ background.ts opens the video in an inactive tab,
                             content.ts there reads the transcript and sends it back
```

- **Content script** (`src/content/`): finds video cards, draws the bubbles, applies channel rules and dimming, and queues titles for scoring. It never reads the API key.
- **Background service worker** (`src/background/`): loads the settings, checks the cache and the daily budget, calls the AI and saves the results.
- **Transcript checks** open the video in an inactive tab instead of a hidden iframe: Brave crashes the tab that holds a hidden YouTube frame.
- **Prompts** treat titles and transcripts as untrusted data, and everything from YouTube or the AI is shown with `textContent`, never `innerHTML`.

## Project structure

```
public/            manifest.json, options.html, popup.html, icons
src/
  background/      service worker: cache, daily budget, AI calls, transcript tabs
  content/         runs on YouTube: cards, bubbles, batching, filters, transcript reading
  options/         settings page, topic lists
  popup/           toolbar popup
  shared/          AI client (llm.ts), message types, cache helpers
  __tests__/       unit tests
```

## Privacy

- Video titles and, for transcript checks, transcripts are sent to the AI provider you configure. Nothing else leaves your browser.
- Settings, the API key, cached scores and the request count are stored in `chrome.storage.local` on your device.
- Storage is restricted to the extension's own pages (`setAccessLevel("TRUSTED_CONTEXTS")`). The content script running in YouTube tabs can't read it; the background sends it only the display settings, never the API key.
- The API key is sent only to your configured base URL, over https (or localhost), from the background service worker.
- For extra safety, use a separate API key with a low credit limit for this extension.

## Known limitations

- **YouTube markup changes.** Card, channel and transcript selectors may need updating when YouTube changes its layout (see `src/content/youtube.ts` and `src/content/transcript.ts`).
- **Transcript checks open a tab** for 10–20 seconds and may add the video to your watch history.
- **Free models vary.** `openrouter/free` can route to a different model each time, and an occasional answer that isn't valid JSON pauses scoring until you rescore from the popup.
- **No per-minute limit.** OpenRouter's free models allow 20 requests a minute. Batching and the cache keep usage low, but fast scrolling through many new videos could exceed it.

## License

MIT. See [LICENSE](LICENSE).
