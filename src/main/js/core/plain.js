// Small things every part says the same way: who is asking, a label that is safe to show, a place in words.
const headers={'User-Agent':'FlowChannel/0.1 (local interactive viewer; Node.js)'};
const label=v=>typeof v==='string'&&v.trim()?v.replace(/[\u0000-\u001f‪-‮⁦-⁩<>]/g,' ').trim().slice(0,32):undefined;
// The same place as one line of words: "Paris, Texas, United States".
const placeName=spot=>[spot.name,spot.admin1!==spot.name&&spot.admin1,spot.country].filter(Boolean).join(', ');
export {headers,label,placeName};
