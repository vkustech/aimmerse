# Extensions and drivers

An extension is an ability with a fixed interface, such as pictures, maps or weather. A driver is one way of doing it. The flow asks the extension, and the extension asks its drivers in order until one knows the answer. `aimmerse --sources` prints the extensions, their drivers and every address a driver may ask.

Drivers come in these kinds:

- `api`: a built-in integration with an outside service
- `model`: the writing model does it with its own tools
- `library`: it runs on this computer; your own module may be of this kind
- `declared`: an outside JSON API described as data ([config.md](config.md#declared-drivers))
- `code`: a module of your own

## What each ability asks

These abilities take a driver of code. The driver answers one call: it receives what is asked and a context, and returns, or promises, the answer.

| Ability | Call | Receives | Returns |
| --- | --- | --- | --- |
| pictures | `search` | the search words | a list of up to six `{image,title}`, image being an https address, and maybe `by`, `page`, `licence` (words, or true for the public domain), `width`, `height` |
| facts | `ask` | the words, at most 80 characters | `{title,text}` and maybe `page`, or a list of up to six |
| places | `find` | the name, at most 80 characters | `{name,lat,lon}` and maybe `country`, `region`, or a list of up to six, the best first |
| pages | `read` | the address: public https only; null is the answer for a page that is not the driver's | `{title,text}` and maybe `about`, `links:[[name,address]]`, `numbers:[{title,unit,items:[[name,amount]]}]`, `pictures:[[words,address,page]]` |
| maps | `tile` | `{kind,z,x,y}`: kind is `"relief"` (z 0-13) or `"vector"` (z 0-14) | bytes, at most 6 MB: for relief a PNG of 256 by 256 pixels in the Terrarium encoding, for vector an unpacked Mapbox Vector Tile in the OpenMapTiles schema |
| transit | `network` | `{place,mode,radius}`: mode is `"subway"`, `"light_rail"`, `"tram"` or `"monorail"`, radius is in km | `{stations:[{name,lat,lon}],lines:[{ref,name,color,runs:[[0,1,2]]}]}` and maybe `place`: a run lists stations by their index in the order the line stops, one run per branch; 2-800 stations, 1-40 lines, every station on a line |
| weather | `forecast` | the name of the place, at most 80 characters | `{place,localTime,now:{temp,sky},hours:[{day,at,temp,sky}],days:[{day,min,max,sky}]}`: at most 8 hours and 7 days, either list may be empty |
| data | `find` | `{words,places,things,years}`: the measure in words, two lists of names (either may be empty), and `{from,to}`, `{list}` or null | `{title,unit,rows:[[name,number,year]],source:{name,url,licence}}` and maybe `note`: the year may be left out, each name stands once for a year, at most 2000 rows |

The context holds:

- `fetch`: the driver's way to the network (see [What a driver may reach](#what-a-driver-may-reach))
- `signal`: aborted when the answer is no longer wanted or takes too long: 60 seconds for transit, 15 for the rest
- `language`: two letters, for transit, weather and data
- `locate(name)`, for transit and weather: the place of a name as `{name,lat,lon,region,country}`, or null, from the places extension

Rules for every answer:

- `null` means "not known here", and so does an empty list. The next driver is asked.
- A thrown error means "failed". The next driver is asked, and the reason is printed once.
- Every answer is checked. Words are cut to size, and fields that are not part of the contract are dropped. A wrong shape is refused with a reason such as `places[0].lat must be a number from -90 to 90; it is the text "59"`. In a list of pictures, facts or places, the entries that are right are kept.
- A driver is asked at most 30 times a session for pictures and facts, 100 for transit and data, 200 for places and weather, 300 for pages and 20000 for maps.

More of the weather's fields may be given:

- on the forecast: `at` (`[lat,lon]`) and `zone`
- on `now`: `feels`, `humidity`, `daylight`
- on an hour: `chance`, `seeKm`
- on a day: `chance`, `sunrise`, `sunset`, `daylightHours`
- on any of the three: `cloud`, `rainMm`, `snowCm`, `wind`, `gusts`, `windFromDeg`

Temperatures are in °C and wind in m/s. `localTime` is written `2026-03-01 14:00`, an hour's `at` `14:00`, a `day` `2026-03-01`. `sky` is one of the words of the built-in driver, such as `clear`, `overcast`, `rain` or `snow`; a wrong word is refused with the whole list.

## A driver of code

The tests run this module:

```js
// The weather from a station of one's own: the only place it knows is the harbour.
export const id='sample-weather',kind='code';
export const declares=[{id:'sample-station',provider:'sample-station',name:'Harbour station',kind:'weather',
  purpose:'What the station at the harbour measures now.',entry:{now:'https://station.aimmerse-sample.org/now.json'},
  sends:'only the address',credit:{title:'Harbour station',href:'https://station.aimmerse-sample.org/'}}];
export const calls={
  async forecast(place,{fetch,signal}){
    if(place.toLowerCase()!=='the harbour')return null; // not known here: the next driver is asked
    const res=await fetch('https://station.aimmerse-sample.org/now.json',{signal});
    if(!res.ok)throw Error('the station answered '+res.status);
    const m=await res.json(); // {"time":"2026-03-01 14:00","celsius":4.5,"sky":"overcast","metresPerSecond":9,"degrees":270}
    return {
      place:'The harbour',localTime:m.time,
      now:{temp:m.celsius,sky:m.sky,wind:m.metresPerSecond,windFromDeg:m.degrees},
      hours:[],days:[]
    };
  }
};
```

Save it beside your configuration and name it there:

```json
{"extensions": {
  "sample-weather": {"for": "weather", "kind": "code", "module": "./sample-weather.js"},
  "weather": {"prefer": ["sample-weather"]}
}}
```

A module exports four things:

- `id`: small letters, digits and dashes; the same as its key in the configuration, and not taken by another driver or service
- `kind`: `"code"` or `"library"`, the same as in the configuration
- `declares`: one entry for each outside service it asks; an empty list if it asks none
- `calls`: the one call of its ability, and no other

An entry has `id`, `provider`, `name`, `kind`, `purpose`, `sends` (what goes out, in plain words) and `entry` (its addresses by role). It may have `also` (further hosts, such as `"files.museum.org"` or `"*.museum.org"`), `credit`, `links`, `terms`, `key`, `env`, `rule` and `contact`. Its `kind` is one of the groups `--sources` prints, in small letters, such as `pictures`, `knowledge`, `maps`, `weather`, `transit` or `open web`. Entries join the table that `--sources` prints, marked with the file they came from.

`contact: true` says that the service asks its clients to name a contact: the owner's, if [the configuration has one](config.md#contact), is then in the `User-Agent` of every request to the entry's hosts. `contact: {query: "<name>"}` puts it into the address instead, as the parameter of that name. The driver itself never sees it. A `User-Agent` your driver sets is left as it is.

There is a sample for each ability in `src/test/resources/drivers` of the repository.

## What a driver may reach

The `fetch` in the context asks only the hosts of the driver's own entries. Any other host is refused, and so is a redirect to one: redirects are followed one at a time, five at most, each checked like the first. A driver that declares nothing reaches nothing. An entry switched off under `entrypoints` is not reached either.

Declared addresses must be plain https on public hosts, written out in full. This computer, private networks, addresses written as numbers and keys in an address are refused.

This is a fence, not a sandbox. The module runs inside the server with the rights of your user, and could use Node.js to go around the fence. Load only code you trust.

## What a writing model may change

While it writes, the model may, for one session:

- prefer or avoid drivers of pictures, facts, places and data
- change settings within the ranges `--sources` prints
- bring up to six declared drivers of pictures, facts or places, each asked at most 30 times
- undo any of this

A driver the model brings is held to more than one of yours, because a misleading page could talk the model into sending what it knows to a host of the page's choice:

- Its addresses are public https, without keys, headers, cookies, user names or passwords. It never gets your contact.
- The host is written out, never made from a placeholder.
- An address has one kind of placeholder: `{words}` in `search` (or `{name}` for places), and `{id}` in `item`, filled from the host's own answer.
- The words are cut to 80 characters and encoded. Only letters, digits, spaces and the marks `. , ' ’ & ( ) -` are left in them.
- The rest of the address is short: at most 160 characters after the host, with no spaces or encoded text.
- Dropping a driver makes no room for another: six sets of addresses in a session.
- The first time its host is asked, the terminal says so in one line, with the host and the ability.

These limits make a leak small and visible, not impossible: search words are still words the model chose. `"bring": "off"` closes this way.

The model may not touch an extension you locked, switch on what you switched off, change the addresses of a built-in driver, or reorder pages, maps, transit and weather. Your own `prefer` outranks its `avoid`.

It can never bring code. A line of the model's that carries a module, a path or code is refused. The model reads pages and answers written by strangers, and code could do anything your user can. So code comes only from the configuration, which only you write.
