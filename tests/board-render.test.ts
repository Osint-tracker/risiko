import {test} from 'node:test';
import assert from 'node:assert/strict';
import {boardMap} from '../src/gui/views/BoardMap.ts';
import {createGame,project} from '../src/engine/RisikoRulesEngine.ts';
// @ts-ignore: plain ESM build script
import {readGray,GRAIN_MAP} from '../scripts/make-board-grain.mjs';

test('trama stampata: l’immagine unica ripete esattamente la piastrella con la stessa fase del pattern',()=>{
  const tile=readGray('public/art/territory-ink.png'),map=readGray('public/art/territory-ink-map.png');
  assert.equal(map.w,GRAIN_MAP.width*1.5);assert.equal(map.h,GRAIN_MAP.height*1.5);
  for(let y=0;y<map.h;y++)for(let x=0;x<map.w;x++){
    const expected=tile.px[((GRAIN_MAP.y*1.5+y)%576)*576+(GRAIN_MAP.x*1.5+x)%576];
    if(map.px[y*map.w+x]!==expected)assert.fail(`pixel ${x},${y}`);
  }
});

test('plancia: niente maschere né pattern per territorio, ogni trama ha il suo ritaglio',()=>{
  for(const antarctica of [false,true]){
    const s=createGame({players:4,name:'T',difficulties:['medio','medio','medio'],turnSeconds:180,seed:3,antarctica});
    const svg=boardMap({state:project(s,0),config:{players:4,name:'T',difficulties:['medio','medio','medio'],turnSeconds:180,antarctica},viewport:{x:0,y:0,w:1240,h:700},selected:null,target:null,modal:null,inspected:null,mapLayer:'default',objectiveView:false,presenting:false,human:true,cardSelection:[]});
    assert.doesNotMatch(svg,/\smask=/,'una maschera a tutta plancia costa due livelli fuori schermo a ogni ridisegno');
    assert.doesNotMatch(svg,/url\(#land-grain\)/,'un pattern per territorio viene rasterizzato di nuovo a ogni fotogramma');
    const ids=[...svg.matchAll(/data-territory="(\d+)"/g)].map(m=>m[1]);
    assert.equal(ids.length,antarctica?44:42);
    for(const id of ids){assert.match(svg,new RegExp(`<clipPath id="grain-${id}">`));assert.match(svg,new RegExp(`clip-path="url\\(#grain-${id}\\)"`));}
    // The grain image covers every territory.
    for(const [,d] of svg.matchAll(/<clipPath id="grain-\d+"><path d="([^"]+)"/g))
      for(const [x,y] of d.match(/-?\d*\.?\d+/g)!.map(Number).reduce<number[][]>((p,n,i,a)=>i%2?p:[...p,[n,a[i+1]]],[]))
        assert.ok(x>=192&&x<=1056&&y>=48&&y<=800,`punto ${x},${y} fuori dalla trama`);
  }
});
