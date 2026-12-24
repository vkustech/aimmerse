// Numbers of one's own: how many ships call at the harbour, by year. Any other measure is left to the next driver.
export const id='sample-data',kind='code';
export const declares=[{id:'sample-register',provider:'sample-register',name:'Harbour register',kind:'knowledge',
  purpose:'The yearly counts of ships in the harbour register.',entry:{counts:'https://register.aimmerse-sample.org/ships.json'},
  sends:'only the address',credit:{title:'Harbour register',href:'https://register.aimmerse-sample.org/'}}];
export const calls={
  async find({words,years},{fetch,signal}){
    if(!/\bships\b/i.test(words))return null; // not known here: the next driver is asked
    const res=await fetch('https://register.aimmerse-sample.org/ships.json',{signal});
    if(!res.ok)throw Error('the register answered '+res.status);
    const counts=await res.json(); // {"2023":410,"2024":455,"2025":498}
    const all=Object.entries(counts).map(([year,n])=>['The harbour',n,Number(year)]);
    return {title:'Ships calling at the harbour',unit:'ships',rows:years?.from?all.filter(r=>r[2]>=years.from&&r[2]<=years.to):all,
      source:{name:'Harbour register',url:'https://register.aimmerse-sample.org/ships',licence:'CC BY 4.0'}};
  }
};
