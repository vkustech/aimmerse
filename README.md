# aimmerse

[![aimmerse: a typed word brings a photograph of a kingfisher, which parts into layers as the view turns; the guide leads on to Van Gogh's painting of the bird and to Hokusai's wave, and with each the letters and the whole screen change hands](docs/assets/aimmerse.gif)](https://idleware.github.io/aimmerse/)

An endless, AI-written visual channel in your browser.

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

`...` → `This journey` → `Save`: one HTML file that plays by itself.

[Image credits and licences for the animation and demos](docs/credits.md)
