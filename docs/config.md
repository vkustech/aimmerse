# Configuration

The configuration is one JSON file, given on the command line:

```sh
aimmerse --config ./my.json
```

It is read from that path only, relative to the folder the command is run in. There is no default place where a file is looked for. Every key is optional.

`aimmerse --config ./my.json --sources` prints what the file leads to, and stops: every outside service with its purpose, hosts and what is sent, then each extension with its drivers in order and its settings. The ids used below are the ones it prints.

| Key | What it holds |
| --- | --- |
| `entrypoints` | changes to the outside services ([below](#entrypoints)) |
| `extensions` | the order of drivers, settings, and drivers of your own ([below](#extensions)) |
| `contact` | where you can be reached, for the services that ask for it ([below](#contact)) |
| `keys` | keys of the picture sources ([below](#keys)) |
| `models` | the ids of the models that write: `mind`, `hand`, `eye` |
| `api` | the endpoint for `--llm api`: `url`, `key`, `web`, `headers`, `insecure` ([below](#keys)) |
| `mcp` | one live source (MCP), opened at the start: `url`, `headers`, `allow` (the operations that may run), `imageHosts` |
| `sources` | more MCP sources with their access, each opened when the viewer names its address |
| `remember` | `false`: nothing of what the viewer cares about is kept ([below](#remember)) |
| `references` | sites with their colours (`url`, `palette`), used for the screens of a live source from the same domain |

## entrypoints

Each key is the id of a service. `false` switches it off:

```json
{"entrypoints": {"nasa": false}}
```

`"web-search": false` takes the web search from the writing model, whichever it is, and `"open-web": false` stops the reading of pages; each leaves the other as it is.

An object changes a service: `entry` (its addresses by role, one or a list of up to eight), `purpose`, and `key`, the name of the environment variable its key is read from.

```json
{"entrypoints": {
  "overpass": {"entry": {"query": ["https://overpass.example.org/api/interpreter"]}},
  "github": {"key": "MY_GITHUB_TOKEN"}
}}
```

Addresses are https. Plain http is accepted only for this computer and its own network, for a mirror you run yourself.

A new id adds a page of the open web that the writing model may read. It has `name`, `purpose` and `entry`, and carries no key or headers:

```json
{"entrypoints": {
  "city-archive": {"name": "City archive", "purpose": "Old photographs of the city.", "entry": "https://archive.example.org/search?q={words}"}
}}
```

## extensions

An extension is an ability, such as finding pictures; a driver is one way of doing it ([extensions.md](extensions.md)).

`prefer` puts drivers first, `avoid` leaves them out, `set` changes settings, and `lock` keeps the writing model from changing any of it:

```json
{"extensions": {
  "pictures": {"prefer": ["wikipedia", "commons"], "avoid": ["pexels"], "set": {"minLong": 1400}, "lock": true},
  "weather": {"set": {"keep": 30}}
}}
```

`prefer` and `avoid` work for pictures, facts, places and data. The other extensions have one built-in order, which can be changed only once you add a driver of code to them. Your driver is asked last unless you prefer it.

The writing model may bring drivers of its own for a session, as data. `bring` refuses them, and the pages of the open web it may add for a session (`"session"` allows both, the default):

```json
{"extensions": {"bring": "off"}}
```

### Declared drivers

A public JSON API can become a driver of pictures, facts or places without code. `entry` holds its addresses, and `read` says where the answer has what. This one searches for ids, then asks for each:

```json
{"extensions": {
  "met": {
    "for": "pictures", "name": "The Met", "purpose": "Works of art of every age.",
    "entry": {
      "search": "https://collectionapi.metmuseum.org/public/collection/v1/search?q={words}&hasImages=true",
      "item": "https://collectionapi.metmuseum.org/public/collection/v1/objects/{id}"
    },
    "read": {
      "search": {"ids": "objectIDs[0:6]"},
      "item": {"title": "title", "image": "primaryImage", "by": "artistDisplayName", "page": "objectURL", "licence": "isPublicDomain"}
    },
    "credit": {"title": "The Metropolitan Museum of Art", "href": "https://www.metmuseum.org/"}
  }
}}
```

Where one answer holds everything, `read.search` has `items`, the path of the list, and the fields beside it. An address may hold `{words}`, for places also `{name}`, and in `item` also `{id}`; its host is fixed. A path is made of dotted keys, `[n]` and `[a:b]`. The fields are:

- pictures: `title`, `image` (required), `by`, `page`, `licence`, `width`, `height`
- facts: `title`, `text`, `page`
- places: `name`, `lat`, `lon`, `country`, `region`

### Drivers of code

A module of your own can serve pictures, facts, places, pages, maps, transit and weather. The key is the driver's id:

```json
{"extensions": {
  "sample-weather": {"for": "weather", "kind": "code", "module": "./sample-weather.js"},
  "weather": {"prefer": ["sample-weather"]}
}}
```

`kind` is `"code"` or `"library"`, as the module says of itself. `module` is a path from the configuration's folder that begins with `./` or `../`, an absolute path, or the name of a package that Node.js finds from that folder. `name` and `purpose` are optional words. [extensions.md](extensions.md) shows how to write one.

## Contact

Some services ask the programs that use them to say how their operator can be reached. `contact` is that address, an e-mail address or an https page of yours, set once for all of them:

```json
{"contact": "you@example.org"}
```

Nothing is built in: without it no service is told an address. With it, Wikimedia answers up to 200 questions a minute instead of the 10 it allows a client it knows only by its IP address, and gives out its original files; aimmerse asks at most 150 and 9. Use an address that really reaches you: Wikimedia may block clients whose contact is not real.

It goes only to the services that take it: Wikimedia Commons, Wikipedia, Wikidata and the Overpass API. `--sources` marks each of them with "gets your contact, if you give one", and says at the end whether a contact is set, never which. They read it in the name every request carries: `aimmerse/<version> (you@example.org) node/<version>`. All others get that name without it, and so does every page of the open web. It is not printed, not saved in a journey and not sent to the page in the browser.

A driver of your own can take it too: `"contact": true` in a declared driver, or in an entry of a [driver of code](extensions.md#a-driver-of-code). Where a service wants it in the address instead, `{"query": "<name>"}` names the parameter:

```json
{"contact": "https://example.org/contact", "extensions": {
  "city-museum": {
    "for": "pictures", "name": "City museum", "purpose": "Works from the city's collection.",
    "entry": {"search": "https://museum.example.org/api/search?q={words}"},
    "read": {"search": {"items": "works", "title": "name", "image": "picture"}},
    "contact": {"query": "mailto"}
  }
}}
```

A driver the writing model brings never gets it. `keys.contact` is the older spelling of the same thing and still works; `contact` wins over it.

## Remember

aimmerse keeps a short list of subjects the viewer has shown interest in, so that the next start can open near one of them. It is on by default, and the viewer can switch it off, forget one subject or forget all. This switches it off for good, whatever the viewer has set:

```json
{"remember": false}
```

The list is one file, `interests.json`, in the data folder, readable by your account only: at most sixty subjects of a few words each, with a weight that halves every thirty days and the day it was last fed. A subject comes from what the viewer typed (as the writing model named it, never the line itself), marked, pressed, zoomed into or stayed with. Nothing is kept from a live source or an address the viewer opened, from a picture they brought, or of the weather and the hour.

The writing models are told the ten strongest subjects as plain words, as part of what they are asked, under the account they write with. The list itself is sent to no other service, and it is not in a saved journey or in what is printed. A scene the models write about such a subject looks for its pictures and facts like any other.

With `false` the file is neither read nor written; one that is there already stays until you delete it. `--fresh` starts without reading it, adds nothing to it and does not erase it.

## Keys

| Source | Where its key goes | Without it |
| --- | --- | --- |
| Pexels | `keys.pexels` | not asked |
| Openverse | `keys.openverse`: `id` and `secret` | asked without a key, after the others |
| GitHub | `GITHUB_TOKEN` or `GH_TOKEN` in the environment; it is sent only with an address you typed yourself, never with one a writer chose | GitHub's hourly limit for readers without an account |
| Anthropic (`--llm claude`) | `ANTHROPIC_API_KEY` in the environment | the sign-in of `ant auth login` |
| An endpoint (`--llm api`) | `AIMMERSE_API_KEY` in the environment, or `api.key` | asked without a key |
| MCP sources | `headers` of `mcp` or of the entry in `sources` | asked without them |

A source in `sources` must be a public https address. `"private": true` on its entry lets it lie on your own network or computer; nothing else can.

A key is not sent to an endpoint on another computer over plain `http://`, where anyone on the way could read it: the start stops with the reason. The same holds for `api.headers` whose name speaks of a key, a token or a sign-in. Endpoints on this computer (`localhost`, `127.0.0.1`) are asked as they are. For a server on a network you trust, `"api": {"insecure": true}` allows it.

With Codex as the writer, every thread is opened without your Codex tools (shell, MCP servers, connectors). A Codex that cannot do that stops the start with the reason. `--open-codex-threads` goes on anyway: the writers can then reach those tools, so use it only if you accept that.

```json
{"keys": {
  "pexels": "<your key>",
  "openverse": {"id": "<client id>", "secret": "<client secret>"}
}}
```

A file with keys in it is a secret: keep it out of a repository.

## What is refused

A malformed `entrypoints`, `extensions` or `contact` stops the start with the reason. For example:

| Configuration | Reason |
| --- | --- |
| `{"contact": "me"}` | an e-mail address or an https address |
| `{"entrypoints": {"nope": false}}` | there is no such source to switch off |
| `{"entrypoints": {"codex": false}}` | this is chosen with --llm, --api, the environment or "sources", not here |
| `{"entrypoints": {"overpass": {"entry": {"query": "http://example.org/"}}}}` | only https addresses, or http for this computer and its own network |
| `{"entrypoints": {"overpass": {"entry": {"query": "https://example.org/?api_key=1"}}}}` | an address must not carry a key |
| `{"extensions": {"pictures": {"set": {"minLong": 9000}}}}` | pictures.minLong is an integer from 800 to 2400 |
| `{"extensions": {"weather": {"prefer": ["open-meteo"]}}}` | weather has one way of working; nothing to reorder |
| `{"extensions": {"mine": {"for": "maps", "name": "Mine", "purpose": "Mine."}}}` | "for" is one of pictures, facts, places |

A driver of code that is wrong does not stop the start. It is left out, with one line that names the file and the fault, and `prefer` and `avoid` are read as if they did not name it.
