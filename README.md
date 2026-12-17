# aimmerse

With Codex:

```bash
codex login
npx aimmerse

# with a picked model
npx aimmerse --model gpt-6.2-sol --eye-model gpt-6.1-terra
```

With Claude:

```bash
ant auth login   # or export ANTHROPIC_API_KEY=...
npx aimmerse --llm claude

# with a picked model
npx aimmerse --llm claude --model claude-opus-5-5 --eye-model claude-haiku-5-5
```
