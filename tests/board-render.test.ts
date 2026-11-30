import {test} from 'node:test';
import assert from 'node:assert/strict';
import {boardMap} from '../src/gui/views/BoardMap.ts';
import {grainRect,pathBounds} from '../src/gui/views/grainRects.ts';
import {createGame,project} from '../src/engine/RisikoRulesEngine.ts';
// @ts-ignore: plain ESM build script
import {readGray,grainTerritories} from '../scripts/make-board-grain.mjs';

test('trama stampata: ogni immagine ripete esattamente la piastrella con la fase del pattern originale',()=>{
  const tile=readGray('public/art/territory-ink.png');
  for(const t of grainTerritories()){
    const r=grainRect(t.path),img=readGray(`public/art/grain/${t.id}.png`);
    assert.equal(img.w,r.pw);assert.equal(img.h,r.ph);
    for(let y=0;y<img.h;y++)for(let x=0;x<img.w;x++)
      if(img.px[y*img.w+x]!==tile.px[((r.py+y)%576)*576+(r.px+x)%576])assert.fail(`territorio ${t.id}: pixel ${x},${y}`);
  }
});

test('trama stampata: l’immagine copre il territorio e non lo supera di oltre un pixel di trama',()=>{
  for(const t of grainTerritories()){
    const b=pathBounds(t.path),r=grainRect(t.path);
    assert.ok(r.x<=b.x0&&r.y<=b.y0&&r.x+r.width>=b.x1&&r.y+r.height>=b.y1,`territorio ${t.id} scoperto`);
    assert.ok(b.x0-r.x<2/3+1e-9&&b.y0-r.y<2/3+1e-9&&r.x+r.width-b.x1<2/3+1e-9&&r.y+r.height-b.y1<2/3+1e-9,`territorio ${t.id}: immagine troppo grande`);
  }
});

test('plancia: niente maschere né pattern per territorio, ogni trama ha il suo ritaglio',()=>{
  for(const antarctica of [false,true]){
    const config={players:4,name:'T',difficulties:['medio','medio','medio'],turnSeconds:180,seed:3,antarctica} as const;
    const s=createGame({...config,difficulties:[...config.difficulties]});
    const svg=boardMap({state:project(s,0),config:{...config,difficulties:[...config.difficulties]},viewport:{x:0,y:0,w:1240,h:700},selected:null,target:null,modal:null,inspected:null,mapLayer:'default',objectiveView:false,presenting:false,human:true,cardSelection:[]});
    assert.doesNotMatch(svg,/\smask=/,'una maschera a tutta plancia costa due livelli fuori schermo a ogni ridisegno');
    assert.doesNotMatch(svg,/url\(#land-grain\)/,'un pattern per territorio viene rasterizzato di nuovo a ogni fotogramma');
    const ids=[...svg.matchAll(/data-territory="(\d+)"/g)].map(m=>m[1]);
    assert.equal(ids.length,antarctica?44:42);
    for(const id of ids){
      assert.match(svg,new RegExp(`<clipPath id="grain-${id}">`));
      assert.match(svg,new RegExp(`clip-path="url\\(#grain-${id}\\)" pointer-events="none"><image [^>]*href="\\./art/grain/${id}\\.png"`));
    }
  }
});
