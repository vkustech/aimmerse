# aimmerse

An endless, AI-written visual channel in your browser.

## Run

```bash
npx aimmerse how does a sextant work
```

Needs Node.js 22.12+ and a signed-in Codex CLI (`codex login`).
With Claude instead: `ant auth login`, then `npx aimmerse --llm claude`.
With any OpenAI-compatible endpoint: `AIMMERSE_API_KEY=… npx aimmerse --api <url> --model <id>`.
All options: `npx aimmerse --help`.

## Share

Three dots → **This journey** → **Save**: one HTML file that plays by itself.
