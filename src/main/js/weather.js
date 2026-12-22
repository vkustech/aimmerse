// What the weather is and will be at a named place, from Open-Meteo (open data,
// no key). Only the name of the place is sent, never where the viewer is. The
// writers get plain facts in physical measures (degrees, millimetres, metres a
// second, how high the sun stands) and compose the sky of a scene from them.
const where='https://geocoding-api.open-meteo.com/v1/search',what='https://api.open-meteo.com/v1/forecast';
// The world's weather codes, in words.
const codes={0:'clear',1:'mostly clear',2:'partly cloudy',3:'overcast',45:'fog',48:'freezing fog',51:'light drizzle',53:'drizzle',55:'heavy drizzle',56:'freezing drizzle',57:'freezing drizzle',
  61:'light rain',63:'rain',65:'heavy rain',66:'freezing rain',67:'freezing rain',71:'light snow',73:'snow',75:'heavy snow',77:'snow grains',80:'light showers',81:'showers',82:'violent showers',
  85:'snow showers',86:'heavy snow showers',95:'thunderstorm',96:'thunderstorm with hail',99:'thunderstorm with heavy hail'};
const winds=['N','NE','E','SE','S','SW','W','NW'],from=deg=>Number.isFinite(deg)?winds[Math.round(((deg%360)+360)%360/45)%8]:undefined;
const round=(v,d=0)=>Number.isFinite(v)?Math.round(v*10**d)/10**d:undefined;
const minutes=t=>{const m=/T(\d\d):(\d\d)/.exec(t||'');return m?+m[1]*60+ +m[2]:null};
// Where the sun stands at a time of a day: how high (0 on the horizon or below, 1 at its noon) and on which side
// (0 where it rises, 1 where it sets; seen facing the equator that is left to right in the north, right to left in the south).
function sunAt(time,rise,set,latitude=0){
  const t=minutes(time),a=minutes(rise),b=minutes(set);if(t===null||a===null||b===null||b<=a)return undefined;
  if(t<=a||t>=b)return {up:false,height:0};
  const part=(t-a)/(b-a);return {up:true,height:round(Math.sin(Math.PI*part),2),side:round(latitude<0?1-part:part,2)};
}
// How long the sun is up that day. In a polar night or a polar day the service gives sunrise and sunset as the same
// midnight, which would read as a real time: there the hours of daylight say it instead.
const light=(seconds,rise,set)=>{const hours=Number.isFinite(seconds)?round(seconds/3600,1):undefined,polar=hours===0||hours===24||rise&&rise===set;
  return {...(hours!==undefined?{daylightHours:hours}:{}),...(polar?{}:{sunrise:rise?.slice(11,16),sunset:set?.slice(11,16)})}};
const get=async(url,fetcher,signal)=>{
  const res=await fetcher(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(12000)].filter(Boolean)),headers:{Accept:'application/json'}});
  if(!res.ok)throw Error(new URL(url).hostname+' answered '+res.status);
  return res.json();
};
// place: a name as a person would say it ("Lisbon", "Oslo, Norway"). Answers the register's entry for it (name,
// latitude, longitude, admin1, country), or null if no such place is known. Only the name is sent.
async function locate(place,{fetcher=fetch,signal,language='en'}={}){
  const name=String(place||'').replace(/\s+/g,' ').trim().slice(0,80);if(name.length<2)return null;
  // "Oslo, Norway": the register knows names, so the first part is asked for and the rest picks among the answers.
  const [first,...rest]=name.split(',').map(s=>s.trim()).filter(Boolean),more=rest.join(' ').toLowerCase();
  const found=(await get(where+'?'+new URLSearchParams({name:first,count:'5',language:/^[a-z]{2}$/.test(language)?language:'en',format:'json'}),fetcher,signal)).results||[];
  const spot=found.find(r=>more&&[r.country,r.admin1,r.country_code].some(v=>v&&more.includes(String(v).toLowerCase())))||found[0];
  return spot&&Number.isFinite(spot.latitude)&&Number.isFinite(spot.longitude)?spot:null;
}
// The same place as one line of words: "Paris, Texas, United States".
const placeName=spot=>[spot.name,spot.admin1!==spot.name&&spot.admin1,spot.country].filter(Boolean).join(', ');
async function forecast(place,{fetcher=fetch,signal,language='en'}={}){
  const spot=await locate(place,{fetcher,signal,language});if(!spot)return null;
  const w=await get(what+'?'+new URLSearchParams({latitude:spot.latitude.toFixed(3),longitude:spot.longitude.toFixed(3),timezone:'auto',forecast_days:'7',wind_speed_unit:'ms',
    current:'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,rain,snowfall,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day',
    hourly:'temperature_2m,precipitation_probability,precipitation,snowfall,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility',
    daily:'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,sunrise,sunset,daylight_duration'}),fetcher,signal);
  const d=w.daily||{},h=w.hourly||{},c=w.current||{},dayOf=t=>Math.max(0,(d.time||[]).indexOf(String(t).slice(0,10)));
  const sun=t=>{const i=dayOf(t);return sunAt(t,d.sunrise?.[i],d.sunset?.[i],spot.latitude)};
  const air=(code,cloud,rain,snow,wind,gusts,deg)=>({sky:codes[code]||'unknown',cloud:round(cloud),rainMm:round(rain,1)||0,snowCm:round(snow,1)||0,wind:round(wind,1),gusts:round(gusts,1),windFrom:from(deg),windFromDeg:round(deg)});
  // The next day in steps of three hours, from the hour that is now.
  const start=Math.max(0,(h.time||[]).findIndex(t=>t>=String(c.time||'').slice(0,13)));
  const hours=[];for(let i=start;i<(h.time||[]).length&&hours.length<8;i+=3)hours.push({at:h.time[i].slice(11,16),day:h.time[i].slice(0,10),temp:round(h.temperature_2m?.[i]),chance:round(h.precipitation_probability?.[i]),
    ...air(h.weather_code?.[i],h.cloud_cover?.[i],h.precipitation?.[i],h.snowfall?.[i],h.wind_speed_10m?.[i],h.wind_gusts_10m?.[i],h.wind_direction_10m?.[i]),seeKm:round((h.visibility?.[i]||0)/1000),sun:sun(h.time[i])});
  const days=(d.time||[]).map((t,i)=>({day:t,weekday:new Date(t+'T12:00:00Z').toLocaleDateString('en',{weekday:'long',timeZone:'UTC'}),max:round(d.temperature_2m_max?.[i]),min:round(d.temperature_2m_min?.[i]),chance:round(d.precipitation_probability_max?.[i]),
    ...air(d.weather_code?.[i],undefined,d.precipitation_sum?.[i],d.snowfall_sum?.[i],d.wind_speed_10m_max?.[i],d.wind_gusts_10m_max?.[i],d.wind_direction_10m_dominant?.[i]),...light(d.daylight_duration?.[i],d.sunrise?.[i],d.sunset?.[i])}));
  return {place:placeName(spot),at:[round(spot.latitude,2),round(spot.longitude,2)],localTime:String(c.time||'').replace('T',' '),zone:w.timezone,
    units:'temperature °C, rain mm, snow cm, wind m/s, cloud % of the sky, sun height 0-1 (1 its noon) and side 0-1 (0 where it rises, 1 where it sets)',
    now:{temp:round(c.temperature_2m),feels:round(c.apparent_temperature),humidity:round(c.relative_humidity_2m),daylight:c.is_day===1,
      ...air(c.weather_code,c.cloud_cover,c.precipitation,c.snowfall,c.wind_speed_10m,c.wind_gusts_10m,c.wind_direction_10m),sun:sun(c.time)},
    hours,days,source:{title:'Open-Meteo',href:'https://open-meteo.com/'}};
}
export {forecast,sunAt,locate,placeName};
