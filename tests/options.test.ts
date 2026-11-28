import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGame,applyCommand,assertState,armyCap,owned,exchangeValue} from '../src/engine/RisikoRulesEngine.ts';
import {narrateBots,narrationLines,resetNarrationMemory} from '../src/engine/Narration.ts';
import {makeBackup,parseBackup} from '../src/services/Backup.ts';
import {loadSettings,saveSettings,defaultPreferences} from '../src/services/Settings.ts';
import {territories} from '../src/data/mapGraph.ts';
import type {GameState,GameConfig} from '../src/engine/types.ts';

const config=(extra:Partial<GameConfig>={})=>({players:3,name:'Test',difficulties:['medio','medio'],turnSeconds:180,seed:11,...extra}) as GameConfig;
// Seeded generator so the narration choices are reproducible.
const seeded=(seed:number)=>()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;};

function conquestTurn(bot=1,count=4){
  const before=createGame(config());
  before.phase='ATTACK';before.round=6;before.active=bot;
  const after=structuredClone(before) as GameState;
  const taken=owned(before,0).slice(0,count);
  for(const to of taken){
    const from=territories[to].neighbors.find(n=>before.board[n].owner===bot)??owned(before,bot)[0];
    after.log.push({type:'onDiceRolled',player:bot,message:'',from,to,defender:0,losses:[0,1]} as never);
    after.log.push({type:'onGameStateUpdate',player:bot,message:'',territory:to,action:'conquer',from,to,count:1} as never);
    after.board[to]={owner:bot,armies:1};
  }
  return {before,after};
}

test('narrazione: oltre cento frasi, ogni categoria varia e solo segnaposto noti',()=>{
  const all=Object.values(narrationLines).flat();
  assert.ok(all.length>=100,`solo ${all.length} frasi`);
  for(const [kind,lines] of Object.entries(narrationLines)){
    assert.ok(lines.length>=4,`${kind}: poche varianti`);
    assert.equal(new Set(lines).size,lines.length,`${kind}: frasi duplicate`);
    for(const line of lines)for(const [,key] of line.matchAll(/\{(\w+)\}/g))assert.ok(['bot','victim','terr','n','il','Il','del','in','sul','nome'].includes(key),`${kind}: segnaposto {${key}}`);
  }
});

test('narrazione: un bot che sfonda contro il giocatore viene raccontato, senza segnaposto residui',()=>{
  resetNarrationMemory();
  const {before,after}=conquestTurn();
  const lines=narrateBots(before,after,0,()=>0);
  assert.ok(lines.length>=1&&lines.length<=3);
  for(const line of lines){assert.match(line,new RegExp(after.players[1].name));assert.doesNotMatch(line,/[{}]/);}
});

test('narrazione: non compare sempre e cambia frase da un turno all\'altro',()=>{
  resetNarrationMemory();
  const {before,after}=conquestTurn();
  assert.deepEqual(narrateBots(before,after,0,()=>.99),[]);
  const rng=seeded(7),seen=new Set<string>();let silent=0;
  for(let i=0;i<60;i++){const lines=narrateBots(before,after,0,rng);if(!lines.length)silent++;lines.forEach(l=>seen.add(l));}
  assert.ok(seen.size>=6,`solo ${seen.size} frasi diverse`);
  // The same quiet turn should not be narrated every time.
  const quiet=createGame(config());quiet.phase='ATTACK';quiet.active=1;
  const calm=structuredClone(quiet) as GameState;
  let told=0;const r2=seeded(3);
  for(let i=0;i<40;i++)if(narrateBots(quiet,calm,0,r2).length)told++;
  assert.ok(told<40);assert.ok(silent<60);
});

test('limite 130: attivo di default, rimovibile a inizio partita, salvataggi accettati',()=>{
  assert.equal(armyCap({}),130);assert.equal(armyCap({armyLimit:false}),Infinity);
  const capped=createGame(config());assert.equal(capped.armyLimit,undefined);
  const free=createGame(config({armyLimit:false}));assert.equal(free.armyLimit,false);
  for(const s of [capped,free]){
    s.phase='TRIS_EXCHANGE';s.round=5;s.active=0;s.order=s.players.map(p=>p.id);s.players.forEach(p=>p.setupRemaining=0);s.reinforcements=0;
    s.board.forEach((t,i)=>{t.owner=i===41?0:i%2+1;t.armies=1;});
    s.board[0].owner=0;s.board[41].armies=128;
    for(const id of [0,3,6]){s.deck=s.deck.filter(c=>c!==id);s.discard=s.discard.filter(c=>c!==id);s.players.forEach(p=>p.cards=p.cards.filter(c=>c!==id));}
    s.players[0].cards.push(0,3,6);
  }
  const value=exchangeValue(free,0,[0,3,6]);assert.ok(value>1);
  assert.equal(applyCommand(capped,0,{type:'EXCHANGE',cards:[0,3,6]}).reinforcements,1);
  let next=applyCommand(free,0,{type:'EXCHANGE',cards:[0,3,6]});
  assert.equal(next.reinforcements,value);
  next.phase='REINFORCEMENT';
  next=applyCommand(next,0,{type:'PLACE',territory:41,count:value});
  assert.equal(next.board[41].armies,128+value);assertState(next);
  const profile={name:'Test',results:[]};
  assert.deepEqual(parseBackup(JSON.stringify(makeBackup(next,profile))).game,next);
  assert.throws(()=>createGame(config({armyLimit:'no' as never})));
});

test('impostazioni: ricordate tra le partite, valori estranei ignorati',()=>{
  const store=new Map<string,string>();
  const fake={getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>{store.set(k,v);},removeItem:(k:string)=>{store.delete(k);}};
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{value:fake,configurable:true,writable:true});
  try{
    assert.deepEqual(loadSettings(),{config:{},preferences:defaultPreferences});
    assert.equal(defaultPreferences.narration,true);
    assert.equal(defaultPreferences.advisor||defaultPreferences.continents||defaultPreferences.borders,false);
    saveSettings(config({armyLimit:false,botSpeed:2,antarctica:true,endMode:'countdown',countdownMinutes:30,seed:99}),{...defaultPreferences,narration:false,advisor:true});
    const back=loadSettings();
    assert.equal(back.config.armyLimit,false);assert.equal(back.config.botSpeed,2);assert.equal(back.config.antarctica,true);
    assert.equal(back.config.countdownMinutes,30);assert.equal(back.config.players,3);
    assert.equal((back.config as GameConfig).seed,undefined,'il seme non va ricordato');
    assert.equal(back.preferences.narration,false);assert.equal(back.preferences.advisor,true);assert.equal(back.preferences.borders,false);
    store.set('risiko-settings',JSON.stringify({version:1,config:{players:9,botSpeed:7,armyLimit:'x'},preferences:{narration:'yes',animationFilter:'boom'}}));
    assert.deepEqual(loadSettings(),{config:{},preferences:defaultPreferences});
    store.set('risiko-settings','{rotto');
    assert.deepEqual(loadSettings(),{config:{},preferences:defaultPreferences});
  }finally{
    if(previous)Object.defineProperty(globalThis,'localStorage',previous);else delete (globalThis as {localStorage?:unknown}).localStorage;
  }
});
