const SUITS = ["♠","♥","♣","♦"];
const RANKS = ["A","2","3","4","5","6","7","8","9","10","J","Q","K"];
export function createDeck() {
  const cards=[];
  for(let deck=0;deck<2;deck++){
    for(const suit of SUITS) for(const rank of RANKS) cards.push({id:`${deck}-${suit}-${rank}`,suit,rank});
    cards.push({id:`${deck}-joker-1`,suit:"JOKER",rank:"JOKER"},{id:`${deck}-joker-2`,suit:"JOKER",rank:"JOKER"});
  }
  return cards;
}
export function shuffle(cards) {
  const a=[...cards];
  for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
  return a;
}
const value = r => ({A:1,J:11,Q:12,K:13}[r] || Number(r));
const isJoker = c => c.suit==="JOKER";
function combinations(arr, size) {
  const out=[];
  function walk(start, chosen){if(chosen.length===size){out.push([...chosen]);return;}for(let i=start;i<arr.length;i++){chosen.push(arr[i]);walk(i+1,chosen);chosen.pop();}}
  walk(0,[]);return out;
}
function validPureSequence(group) {
  if(group.length<3||group.some(isJoker))return false;
  const suit=group[0].suit;if(!group.every(c=>c.suit===suit))return false;
  const vals=group.map(c=>value(c.rank)).sort((a,b)=>a-b);
  return vals.every((v,i)=>i===0||v===vals[i-1]+1);
}
function validSequence(group) {
  if(group.length<3)return false;
  const naturals=group.filter(c=>!isJoker(c));
  if(!naturals.length)return false;
  const suit=naturals[0].suit;if(!naturals.every(c=>c.suit===suit))return false;
  const vals=naturals.map(c=>value(c.rank)).sort((a,b)=>a-b);
  if(new Set(vals).size!==vals.length)return false;
  const jokers=group.length-naturals.length;
  // Try every possible consecutive interval containing the natural ranks.
  for(let start=1;start<=14;start++){
    const end=start+group.length-1;
    if(end>14)continue;
    const needed=Array.from({length:group.length},(_,i)=>start+i);
    if(vals.every(v=>needed.includes(v)) && needed.length-vals.length===jokers)return true;
  }
  return false;
}
function validSet(group) {
  if(group.length<3||group.length>4)return false;
  const naturals=group.filter(c=>!isJoker(c));
  if(!naturals.length)return false;
  return new Set(naturals.map(c=>c.rank)).size===1 && new Set(naturals.map(c=>c.suit)).size===naturals.length;
}
function partitions(cards, memo) {
  if(!cards.length)return [[]];
  const key=cards.map(c=>c.id).sort().join(",");
  if(memo.has(key))return memo.get(key);
  const first=cards[0], rest=cards.slice(1), results=[];
  // A valid group containing the first card must contain 3 or 4 cards.
  for(let size=3;size<=Math.min(4,cards.length);size++){
    for(const tail of combinations(rest,size-1)){
      const group=[first,...tail];
      if(validSequence(group)||validSet(group)){
        for(const remaining of partitions(rest.filter(c=>!tail.includes(c)),memo)){
          results.push([group,...remaining]);
          if(results.length>2000)break;
        }
      }
      if(results.length>2000)break;
    }
    if(results.length>2000)break;
  }
  memo.set(key,results);return results;
}
export function validateDeclaration(hand) {
  if(hand.length!==13)return {valid:false,reason:"A declaration needs exactly 13 cards."};
  const memo=new Map();
  // Fast search for a full partition with at least one pure sequence.
  const all=partitions(hand,memo);
  const ok=all.some(groups=>groups.some(validPureSequence));
  return ok ? {valid:true} : {valid:false,reason:"Invalid declaration. Your 13 cards must form valid sequences/sets, including at least one pure sequence."};
}