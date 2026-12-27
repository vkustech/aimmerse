# What aimmerse does with your data

aimmerse is a server on your computer and one page in your browser. The page asks only that server. The server asks the outside services listed here, and a writing model writes what you see.

This page says what is sent, what is kept, and how to change each. `aimmerse --sources` prints the services as your configuration has them, and asks nobody. The configuration is described in [config.md](config.md).

"The viewer" is whoever sits at the page; "the owner" is whoever starts the program. Often they are the same person.

## What leaves the computer

### To the provider of the writing model

One provider writes everything: OpenAI through the Codex CLI (`--llm codex`, the default), Anthropic (`--llm claude`), or the endpoint you name (`--llm api`). `ANTHROPIC_BASE_URL` in the environment sends what is meant for Anthropic to another address. Two of its models are used, one that writes and one that looks at pictures and searches. The provider receives:

- every line the viewer types, whole, and what they press, point at, zoom into and gather in the basket
- what was shown: the subjects and sentences of recent scenes
- the text of pages, answers of services and records of live sources that were read for the stream
- the pictures the looking model judges, and a picture the viewer drops or pastes
- the weekday, the date and the hour by the clock of this computer, such as "between 14:00 and 15:00"; not the minute, and not the time zone
- the language of the page, without a region
- the screen, coarsely: phone, tablet or desktop, touch or pointer, how many words fit, whether less motion is wanted
- the viewer's pace: whether they linger or hurry, and the seconds a scene stands
- up to ten lasting interests as plain words, while remembering is on ([below](#lasting-interests))

A picture the viewer brings is drawn again in the browser as a JPEG of at most 2048 pixels a side. Its place, date, camera and file name do not go along. The JPEG goes to the writing model at once, and to the looking model when the viewer presses it or zooms into it. No other service gets it.

If the picture has see-through parts, the JPEG shows them on white, and the browser draws the picture a second time as a PNG of the same size, also without what the file carried. This PNG stays on this computer: only the page gets it, to show the picture with its own outline. No model and no service receives it. One over 3 MB is not made use of; the page then shows the JPEG.

Neither the name of this computer nor that of your account on it is among this, nor any path of a file. The programs that carry the questions add something of their own: Codex and the Anthropic library name the operating system and its kind of processor, and Codex sends an identifier of its installation.

What the provider keeps, and for how long, is between you and the provider; this program cannot tell. It asks Codex for threads that are not saved (`ephemeral`).

**Codex adds your own instructions.** Codex puts the global `AGENTS.md` of its home folder into every question, and aimmerse cannot leave it out. When Codex reports this, the program says so at the start and tells the writers to ignore that text. To keep it out, sign in to Codex in an empty folder (`CODEX_HOME=<folder> codex login`) and start aimmerse with the same `CODEX_HOME`.

The stream writes by itself while the page is open, also when nobody types. It stops when the page is closed, or five seconds after its tab is hidden; what was already asked may still finish.

### To the other services

Every service sees the internet address (IP) of your computer, as any site does. It also receives:

| Service | Id | What is sent |
| --- | --- | --- |
| Openverse | `openverse` | search words; with your key, its id and secret |
| Pexels | `pexels` | search words and your key; not asked without one |
| Wikimedia Commons | `commons` | search words or names of files; your contact |
| NASA Image and Video Library | `nasa` | search words |
| iNaturalist | `inaturalist` | the name of a living thing |
| Cleveland Museum of Art | `cleveland` | search words or the name of an artist |
| SMK, the National Gallery of Denmark | `smk` | search words or the name of an artist |
| Victoria and Albert Museum | `vam` | search words |
| Wellcome Collection | `wellcome` | search words |
| Wikipedia | `wikipedia` | titles of articles and search words; your contact |
| World Bank Indicators | `world-bank` | the code of a measure, not the countries asked about |
| Wikidata | `wikidata` | names of things and of a quantity; your contact |
| OpenFreeMap | `openfreemap` | the coordinates of map tiles, which show the region looked at |
| Terrain Tiles | `terrain` | the same |
| Open-Meteo | `open-meteo` | a place name and a language, then the coordinates of that place |
| Overpass API | `overpass` | the kind of lines and a box around a city; your contact |
| GitHub | `github` | the names in a github.com address; your token only for an address the viewer typed |
| ONNX Runtime Web | `onnx-runtime` | a download: only the address |
| U2-Net (small) | `u2net` | a download: only the address |
| Depth Anything V2 Small | `depth-anything` | a download: only the address |
| Codex CLI | `codex` | what the section above lists |
| Anthropic API | `anthropic` | what the section above lists |
| Endpoint of the owner's choice | `api` | what the section above lists, and your headers and key |
| MCP Registry | `mcp-registry` | a plain word or a few |
| Web search of the writing model | `web-search` | the words to find, what the viewer wants answered and the date, to the model's provider |
| The open web | `open-web` | the address of a page or a picture |
| Home page of a brand | `homepage` | the address of a live source's own site |
| Live sources (MCP) | `mcp` | the operations and words the writer asks, and the headers you configured for it; at the viewer's press for an order link, the things in the basket and their number |

"Your contact" is sent only if you set `contact` in the configuration, and only to the four services marked so.

Services and drivers you add in the configuration are not in this table; `--sources` prints them too.

Search words and place names are written by the model from the conversation. They can repeat what the viewer typed.

An address the viewer types is read as typed, over https, with everything in its path and query. The whole line also goes to the model's provider. Do not type a link that holds a secret.

The models for outlines and depth run on your computer; no picture is sent to them. They are fetched at the start, before anybody asks for anything. On macOS the system makes the outlines if its command line tools are installed.

### Under what name

Requests to these services carry the name `aimmerse/<version> node/<version>`. The four that take your contact get it inside that name. There are four differences:

- Codex and the Anthropic library make their own requests and name themselves. Codex and live sources are also told the client name `aimmerse` and its version.
- Headers you set for a live source or an endpoint may replace the name.
- Requests to the open web, and others made by the same reader (GitHub, the register, declared drivers), also say which language is wanted: that of the page first, then English, such as `Accept-Language: de,en;q=.8`. No other language and no region is named.
- A [driver of code](extensions.md#a-driver-of-code) may set a name of its own.

## What a writing model can make the program do

The model reads pages written by strangers, and such a page may try to mislead it. So the program limits what the model's words can cause.

**Addresses.** It may have a page read only if one of these holds:

- the viewer typed the address
- the program has seen it as a link in this session: on a page, in a search, in the answer of a source
- it is the front page of a site under its bare name, such as `https://example.org/`, or of a site already pointed to
- it is made from a page you added under `entrypoints`, or from one the model added within the limits below

Only public https addresses are read, never one on this computer or its network. No cookies are sent. GitHub gets your token only for an address the viewer typed.

**Sources of its own.** For one session the model may describe up to six drivers of pictures, facts or places, and up to eight pages of the open web. They are addresses with a gap for search words of at most 80 characters. A page must have the form of an address already seen. A host is asked at most 30 times, and the terminal names it the first time. [extensions.md](extensions.md#what-a-writing-model-may-change) lists every limit. This makes a leak small and visible, not impossible: search words are words the model chose. `"bring": "off"` refuses all of it:

```json
{"extensions": {"bring": "off"}}
```

**Code.** It can bring none. A line of the model's that carries a module, a path or code is refused. Code comes only from your configuration, and then runs with your rights. The model does write small drawing programs for shapes; they are checked and run in the page, not on the server.

**Live sources.** The viewer opens one, by typing its address or by pressing an offer that names it; one under `mcp` in your configuration is opened at the start. The model may then run the operations that only read. Unless you list them (`allow`), the program tells this from their names and from what the source says of them; it cannot check what the source really does. An order link is made only when the viewer presses for it.

**Your Codex tools.** With Codex, threads are opened without your shell, files, MCP servers and connectors. If the installed Codex does not confirm that, the start stops. `--open-codex-threads` goes on all the same. The models can then reach those tools and read your files, and a page may try to make them do so.

## What is kept on this computer

The data folder is `~/.cache/aimmerse` on macOS and Linux, and `.cache\aimmerse` in your user folder on Windows. `--data`, `AIMMERSE_HOME` and `XDG_CACHE_HOME` move it, in this order. The settings show it at the bottom. Nothing in it is encrypted.

| In the data folder | What it holds | How long |
| --- | --- | --- |
| `files` | pictures and films, by a code made from their address | 500 MB; past that, what was used longest ago goes. Films: the last 12 |
| `depth` | the depth of pictures | 4000 files; past that, the oldest 1000 go at a start |
| `tiles` | map tiles | about 900 files; the oldest go |
| `library.json` | **the search words of pictures and articles, in plain text**, with what was found | 30 days, and the last 800 answers |
| `data` | numbers from the World Bank and Wikidata | 30 days, 50 MB |
| `transit` | the lines of cities | 30 days, 100 MB |
| `mechanisms` | machines built for the stream, with their subjects; what they were built after, in `refs`; and the last 400 answers of Wikipedia about them, with the search words | a machine 365 days after it was last shown, 100 MB; what is in `refs` 30 days, 100 MB; an answer 30 days |
| `words.json` | translated labels of those machines | the last 200 |
| `last.json` | scenes for the next start: up to 9 made and not seen, and the words of the last 3 seen | used for 7 days, by the same version only |
| `language.json`, `look.json` | the chosen language; the look of the screen | until changed |
| `interests.json` | lasting interests ([below](#lasting-interests)) | until they fade or are forgotten |
| `journeys` | every saved journey | **180 days, 1000 MB**; a copy made with "Download" stays |
| `asked` | when Wikimedia was asked, to keep to its limit | only the last minute counts |
| `address` | the private part of the page's address | until you delete it |
| `outline`, `lift` | the small models; the macOS outline tool | until you delete them |
| `codex` | an empty folder in which Codex is started | - |

Where a size and an age are given, files past the age go, and the oldest of the rest until they fit. This is done at the start, once an hour, and when a journey is saved. When a saved journey goes, the terminal says so.

Outside the data folder:

- **A temporary folder** (`flow-pictures-...`, in the system's temporary folder) holds the pictures of the run, the JPEG of a picture the viewer brought among them. It is deleted when the program ends. What a crash leaves there, the next start deletes.
- **The browser** keeps the basket of things gathered from live sources and shops, with names, prices and links, until it is emptied on the page or you clear the site's data.
- **The terminal** shows the first 160 characters of each line the viewer types, what they press, and what is asked. The program writes none of this to a file. `--quiet` leaves it out.

A picture the viewer brings is never put into the data folder, except inside a journey they save, which gets the JPEG. The program holds the JPEG and the PNG in memory until it ends; past 100 MB of such pictures, the one brought longest ago goes. The PNG is written to no file, and the browser is told to store neither. Scenes from live sources and shops are not kept for the next start.

### Removing it

- **Settings, Kept on this computer:** "Empty" beside Pictures deletes all that was looked up: `files`, `depth`, `data`, and `library.json` with its search words. Beside Maps it deletes `tiles` and `transit`. Beside Saved journeys it deletes `journeys`, and beside Machines built it deletes `mechanisms` and `words.json`; these two cannot simply be fetched again. Each "Empty" asks once more before it acts.
- **Settings, What you care about:** "Forget" removes one subject, "Forget all" removes every one.
- **Everything:** stop the program and delete the data folder. It is made anew at the next start.

`--fresh` deletes nothing beyond the limits above. A run with it neither shows nor replaces the kept scenes, and neither reads nor changes the past searches (`library.json`) and the kept look, language and interests; only what is emptied or forgotten in it is gone from the files too. It still uses and fills the other files.

### Lasting interests

`interests.json` is a list of subjects in a few words each. It lets the next start open near one of them.

- **What feeds it:** what the viewer asks about, presses, marks, zooms into or stays with for long. The subject is named by the model, never copied from the line. A scene hurried past lowers its subject.
- **How it fades:** a weight halves every 30 days, and a subject that has become too weak is dropped at the next change. At most 60 are kept.
- **What is never kept:** anything from a live source, from an address the viewer typed or from a picture they brought; the weather and the hour; addresses, file names and long numbers.
- **What is not filtered:** the program does not know which subjects are sensitive. A question about an illness or a person can leave its subject in the list.

The ten strongest go to the writing model's provider with the questions. The viewer can switch remembering off in the settings: nothing is added or told, and the list stays. This switches it off whatever the viewer has set, and the file is neither read nor written:

```json
{"remember": false}
```

## What a saved journey contains

"Save" in the settings writes what was seen in this run, up to the last 60 scenes and the one on the screen, as one HTML file in `journeys`. "Download" puts a copy into your downloads folder; the first one stays in `journeys` until its time there is over.

It contains:

- the scenes with their sentences, figures and maps
- the pictures with author, licence and link, **a picture the viewer brought among them**
- **the lines the viewer typed**, word for word, up to 160 characters each, beside the scenes that answer them; of an address only the site's name is left. Whoever gets the file can read them
- goods shown from a public source, with prices and links
- the language, the look of the screen, and the version of aimmerse

It does not contain films (their still stands instead), the names and links of private sources and of the sources in your configuration, the lasting interests, your contact, or the times at which scenes were made. What such a source showed stays, without its name. Links lose user names, passwords and the parameters that track or carry a key.

The program adds no date. Every JPEG, PNG and WebP, found or brought, is put in without what its file carried besides the picture: place, camera, names, notes, times, and further pictures hidden in it. Its colours and its orientation stay. A file that cannot be read that way is put in as it is, and the terminal says how many were. A sentence can name a day or a place. Your file system has its own date for the file. Look through a journey before you send it.

**Opening it.** The file carries a content policy: only its own scripts run, and the browser loads nothing from outside. So opening it tells nobody. A pressed link opens that site as usual.

**Private instructions.** When Codex has added your `AGENTS.md`, each scene is compared with it as the journey is saved. A scene that repeats eight words in a row from it is left out, and the terminal says so; in languages written without spaces, such as Chinese, Japanese and Thai, it is 24 characters in a row. This has limits: it does not find shorter pieces, other wording or translations. It looks only at the files Codex names, and only at journeys: the screen and `last.json` are not checked.

## Other people on this computer or network

The server listens on `127.0.0.1`, so other computers cannot connect to it. Whoever runs your network can see which services your computer talks to, but not what is said over https.

The page has a private address with a random part, printed in the terminal. Whoever has that address and can run a program on this computer can watch, type, change settings and save journeys, as the viewer can. Without it:

- `/`, and a one-time address that is used up, late or wrong, answers "Use the address printed in the terminal." and nothing more
- everything else is not found
- another site open in your browser cannot send commands, as the server takes them only from its own page

The random part stays the same between starts, so that an open page finds its server again. Delete `address` in the data folder for a new one, or use `--port 0`, which takes a new one at each start.

The program opens the browser by running a system command, and another account that may list the processes of this computer can read what the command is given. So it is not given the private address but a one-time one, which leads to the private one once and within 60 seconds. Whoever reads it later gets only the line above. Somebody who is quicker than your browser would get in, and your browser would show that line instead of the stream: if that happens, stop the program and delete `address`. `--no-open` makes no such address and only prints the private one.

On macOS and Linux the data folder and its files are open to your account only. If `--data` names a folder that others share, the folder stays as it is and the program's own files in it are closed. On Windows the program sets no rights: the folder is as private as the one it lies in, and the terminal says so at the start. An administrator can read everything.

## What the program does not do

- **It sends no telemetry.** It reports to nobody, its authors included, and does not look for updates. `npx` itself asks the npm registry for the package, and Codex follows its own settings.
- **It has no account.** It uses your sign-in or key for the writing model.
- **It uses no camera and no microphone,** and does not ask the browser for them. Pictures come in only when dropped or pasted.
- **It does not ask for your location,** neither the browser nor a service. But the date and the hour go to the model's provider, every service sees your IP address, and a place the viewer asks about goes to Open-Meteo.
- **It sets no cookies** and sends none.

## The switches

| What | Default | To change it |
| --- | --- | --- |
| Who writes | `codex` | `--llm`, `--api` |
| Your Codex tools | closed | `--open-codex-threads` opens them |
| An outside service | on | `{"entrypoints": {"nasa": false}}`, by its id; not for `codex`, `anthropic`, `api` and `mcp` |
| Pages of the open web | read | `{"entrypoints": {"open-web": false}}`, which stops GitHub pages too; the model's own web search has the switch below |
| The model's own web search | on; off with `--llm api` | `{"entrypoints": {"web-search": false}}`, whoever writes; with `--llm api`, `--web-model` turns it on |
| Sources the model brings | for a session, at most 6 drivers | `{"extensions": {"bring": "off"}}` |
| Your contact | not set | `{"contact": "you@example.org"}` |
| Date and hour told to the provider | by this computer's clock | `TZ=UTC` in the environment; they are then those of UTC |
| Lasting interests | on; 60 subjects, halved every 30 days, 10 told | `{"remember": false}`, or the settings |
| Scenes for the next start | 9 scenes, 7 days | `--fresh`, for one run |
| Pictures kept | 500 MB, 12 films | "Empty" in the settings; the size is fixed |
| Map tiles kept | 900 files | "Empty" in the settings; the number is fixed |
| Search words kept | 30 days, 800 answers | "Empty" beside Pictures; `--fresh` for one run |
| Numbers kept | 30 days | `{"extensions": {"data": {"set": {"keep": 1}}}}` |
| Lines of cities kept | 30 days | "Empty" beside Maps |
| Saved journeys kept | 180 days, 1000 MB | "Download" for a copy that stays, "Empty" beside Saved journeys; the limits are fixed |
| Machines kept | 365 days, 100 MB | "Empty" beside Machines built; the limits are fixed |
| Depth of pictures | on; 42 MB fetched once | `--no-depth` or `AIMMERSE_DEPTH=off` |
| Outlines of subjects | on; 20 MB fetched once where the system cannot | `AIMMERSE_CUT=off` |
| Data folder | `~/.cache/aimmerse` | `--data` or `AIMMERSE_HOME` |
| Folder for downloaded journeys | your downloads folder | `--downloads` or `AIMMERSE_DOWNLOADS` |
| Private address | kept between starts | `--port 0` |
| Opening the browser | on | `--no-open` |
| Lines in the terminal | on | `--quiet` |

This configuration sets no contact, remembers no interests, lets the model bring nothing and search nothing on the web, and reads no pages of the open web, GitHub or live sources from the register:

```json
{
  "remember": false,
  "extensions": {"bring": "off"},
  "entrypoints": {"web-search": false, "open-web": false, "homepage": false, "github": false, "mcp-registry": false}
}
```
