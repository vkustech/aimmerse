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
