import './home.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {forecast as asked,sunAt} from '../../main/js/extensions/weather/index.js';
import {locate} from '../../main/js/extensions/places/index.js';
// The core gives the weather its places: so does this test.
const forecast=(place,o={})=>asked(place,{...o,locate:(q,x)=>locate(q,{...x,fetcher:o.fetcher,...(o.reach?{reach:o.reach}:{})})});
// A made-up week at a made-up place, in the shape the open data service answers: hourly from midnight, seven days.
const days=['2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-25','2026-12-26','2026-12-27'];
const hourly=()=>{
  const time=days.flatMap(d=>Array.from({length:24},(_,h)=>d+'T'+String(h).padStart(2,'0')+':00')),n=time.length,at=f=>Array.from({length:n},(_,i)=>f(i));
  return {time,temperature_2m:at(i=>i%24-5.04),precipitation_probability:at(i=>i%100),precipitation:at(i=>i%24===15?2.26:0),snowfall:at(i=>i%24===18?1.04:0),weather_code:at(i=>i%24===15?63:i%24===18?73:i%24===21?95:3),
    cloud_cover:at(()=>88),wind_speed_10m:at(()=>6.66),wind_direction_10m:at(i=>i%24===15?350:225),wind_gusts_10m:at(()=>12.3),visibility:at(()=>8400)};
};
const week={timezone:'Europe/Oslo',current:{time:'2026-12-21T14:15',temperature_2m:-3.6,apparent_temperature:-9.2,relative_humidity_2m:81,precipitation:.4,rain:0,snowfall:.28,weather_code:71,cloud_cover:100,wind_speed_10m:7.94,wind_direction_10m:200,wind_gusts_10m:15.1,is_day:1},
  hourly:hourly(),daily:{time:days,weather_code:days.map((_,i)=>[71,3,0,61,95,45,99][i]),temperature_2m_max:days.map(()=>-1.2),temperature_2m_min:days.map(()=>-7.8),precipitation_sum:days.map(()=>3.33),snowfall_sum:days.map(()=>2.1),
    precipitation_probability_max:days.map(()=>70),wind_speed_10m_max:days.map(()=>9.9),wind_gusts_10m_max:days.map(()=>20.4),wind_direction_10m_dominant:days.map(()=>90),sunrise:days.map(d=>d+'T08:00'),sunset:days.map(d=>d+'T16:00')}};
const places={results:[{name:'Paris',latitude:48.85341,longitude:2.3488,country:'France',country_code:'FR',admin1:'Île-de-France'},{name:'Paris',latitude:33.66094,longitude:-95.55551,country:'United States',country_code:'US',admin1:'Texas'}]};
function service({found=places,answer=week,status=200}={}){
  const asked=[];
  const fetcher=async(url,options)=>{asked.push({url:new URL(url),options});const u=new URL(url);
    if(status!==200)return {ok:false,status,json:async()=>({})};
    return {ok:true,status:200,json:async()=>u.hostname.startsWith('geocoding')?found:answer}};
  return {asked,fetcher};
}
test('The weather of a place is asked for by its name only, and the right one of several is taken by its country or region',async()=>{
  const s=service(),f=await forecast('Paris, Texas',{fetcher:s.fetcher});
  assert.equal(f.place,'Paris, Texas, United States');assert.deepEqual(f.at,[33.66,-95.56]);
  assert.equal(s.asked.length,2);
  const [where,what]=s.asked.map(a=>a.url);
  assert.equal(where.origin+where.pathname,'https://geocoding-api.open-meteo.com/v1/search');
  assert.deepEqual([...where.searchParams.keys()],['name','count','language','format']);assert.equal(where.searchParams.get('name'),'Paris','only the name is looked up; the rest picks among the answers');
  assert.equal(what.origin+what.pathname,'https://api.open-meteo.com/v1/forecast');
  assert.deepEqual([...what.searchParams.keys()],['latitude','longitude','timezone','forecast_days','wind_speed_unit','current','hourly','daily']);
  assert.deepEqual([what.searchParams.get('latitude'),what.searchParams.get('longitude')],['33.661','-95.556']);
  // Nothing about the viewer: no header but the kind of answer, no cookie, no place or address of theirs.
  for(const a of s.asked)assert.deepEqual(Object.keys(a.options.headers),['Accept']);
  assert.equal((await forecast('Paris',{fetcher:service().fetcher})).place,'Paris, Île-de-France, France','without more, the first is taken');
  const odd=service();await forecast('Oslo',{fetcher:odd.fetcher,language:'Russian, as typed'});assert.equal(odd.asked[0].url.searchParams.get('language'),'en','a language is a code of two letters or English');
});
test('An unknown place is null, and a name too short to be one is not even asked',async()=>{
  const s=service({found:{}});assert.equal(await forecast('Nowhereville',{fetcher:s.fetcher}),null);assert.equal(s.asked.length,1,'no forecast is asked for no place');
  const t=service();assert.equal(await forecast(' x ',{fetcher:t.fetcher}),null);assert.equal(t.asked.length,0);
  assert.equal(await forecast('Atlantis',{fetcher:service({found:{results:[{name:'Atlantis'}]}}).fetcher}),null,'a place without coordinates is no place');
});
test('A forecast is told in plain measures: the day in steps of three hours from now, seven days, words for codes, where the wind comes from',async()=>{
  const f=await forecast('Paris, Texas',{fetcher:service().fetcher});
  assert.equal(f.localTime,'2026-12-21 14:15');assert.equal(f.zone,'Europe/Oslo');assert.deepEqual(f.source,{title:'Open-Meteo',href:'https://open-meteo.com/'});
  assert.deepEqual(f.now,{temp:-4,feels:-9,humidity:81,daylight:true,sky:'light snow',cloud:100,rainMm:.4,snowCm:.3,wind:7.9,gusts:15.1,windFrom:'S',windFromDeg:200,sun:{up:true,height:.63,side:.78}});
  assert.equal(f.hours.length,8);assert.deepEqual(f.hours.map(h=>h.at),['14:00','17:00','20:00','23:00','02:00','05:00','08:00','11:00']);
  assert.deepEqual(f.hours.map(h=>h.day),['2026-12-21','2026-12-21','2026-12-21','2026-12-21','2026-12-22','2026-12-22','2026-12-22','2026-12-22']);
  const h=f.hours[0];assert.deepEqual({temp:h.temp,sky:h.sky,wind:h.wind,gusts:h.gusts,windFrom:h.windFrom,seeKm:h.seeKm,sun:h.sun},{temp:9,sky:'overcast',wind:6.7,gusts:12.3,windFrom:'SW',seeKm:8,sun:{up:true,height:.71,side:.75}});
  assert.equal(f.days.length,7);assert.deepEqual(f.days.map(d=>d.sky),['light snow','overcast','clear','light rain','thunderstorm','fog','thunderstorm with heavy hail']);
  assert.deepEqual(f.days[0],{day:'2026-12-21',weekday:'Monday',max:-1,min:-8,chance:70,sky:'light snow',cloud:undefined,rainMm:3.3,snowCm:2.1,wind:9.9,gusts:20.4,windFrom:'E',windFromDeg:90,sunrise:'08:00',sunset:'16:00'});
  assert.match(f.units,/m\/s/);
  // In a polar night the service gives sunrise and sunset as the same midnight: no times are told then, the hours of light are.
  const polar={...week,daily:{...week.daily,sunrise:days.map(d=>d+'T00:00'),sunset:days.map(d=>d+'T00:00'),daylight_duration:days.map(()=>0)}},p=await forecast('Tromsø',{fetcher:service({answer:polar}).fetcher});
  assert.equal(p.days[0].daylightHours,0);assert.ok(!('sunrise' in p.days[0])&&!('sunset' in p.days[0]));assert.equal(p.now.sun,undefined);
  assert.equal((await forecast('Oslo',{fetcher:service({answer:{...week,daily:{...week.daily,daylight_duration:days.map(()=>21960)}}}).fetcher})).days[0].daylightHours,6.1);
});
test('Where the sun stands: below the horizon before sunrise, high at its noon, low and late in the evening, and seen from the south',()=>{
  assert.deepEqual(sunAt('2026-12-21T06:00','2026-12-21T08:00','2026-12-21T16:00',59),{up:false,height:0});
  assert.deepEqual(sunAt('2026-12-21T16:30','2026-12-21T08:00','2026-12-21T16:00',59),{up:false,height:0});
  assert.deepEqual(sunAt('2026-12-21T12:00','2026-12-21T08:00','2026-12-21T16:00',59),{up:true,height:1,side:.5});
  assert.deepEqual(sunAt('2026-12-21T15:00','2026-12-21T08:00','2026-12-21T16:00',59),{up:true,height:.38,side:.88},'evening: low, where it sets');
  assert.deepEqual(sunAt('2026-12-21T15:00','2026-12-21T08:00','2026-12-21T16:00',-33),{up:true,height:.38,side:.13},'in the south one faces north: it sets on the left');
  assert.equal(sunAt('2026-12-21T12:00',undefined,'2026-12-21T16:00'),undefined,'polar night or day: no times, no sun to place');
});
test('A service that fails is an error, said plainly',async()=>{
  await assert.rejects(forecast('Oslo',{fetcher:service({status:500}).fetcher}),/open-meteo\.com answered 500/);
});
