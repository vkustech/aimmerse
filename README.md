# aimmerse

![A kingfisher photograph gains depth, then gives way to paintings and prints by Van Gogh and Hokusai. The colours and lettering change with each work.](docs/assets/aimmerse.gif)

An endless, AI-generated visual channel in your browser.

> _This project is a technological experiment exploring the impact of AI on web UX
> and the shift from **B2C** to **B2AI2C**. It examines how agents turn context
> into an interface and individual interactions into a continuous, hyper-personalized
> flow of information._
>
> _Этот проект — технологический эксперимент, изучающий влияние ИИ на пользовательский
> опыт в вебе и переход от **B2C** к **B2AI2C**. Исследуется, как агенты превращают
> контекст в интерфейс, а отдельные взаимодействия — в непрерывный
> гиперперсонализированный информационный поток._

## Run

```bash
npx aimmerse what causes a solar eclipse
```

| Provider | Authentication | Run |
| --- | --- | --- |
| Codex (default) | `codex login` | `npx aimmerse` |
| Claude | `ant auth login` | `npx aimmerse --llm claude` |
| OpenAI-compatible API | Set `AIMMERSE_API_KEY` if required | `npx aimmerse --api <url> --model <id>` |

`npx aimmerse --help` for all options.

## Share

`...` → `This journey` → `Save`: save a single HTML file that anyone can replay in a browser.

[Image credits and licences for the animation and demos](docs/credits.md)
