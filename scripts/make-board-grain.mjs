// Builds public/art/grain/<territory>.png: the printed-board grain tile
// (public/art/territory-ink.png, 576 px = 384 map units, tiled from the origin)
// cut to each territory's bounds (src/gui/views/grainRects.ts). The board draws
// these plain images clipped to the outlines instead of a <pattern>, which
// Chrome re-rasterizes for every territory on every frame. Every output pixel is
// a copy of a tile pixel with the same phase the pattern had.
import {readFileSync,writeFileSync,mkdirSync,readdirSync,rmSync} from 'node:fs';
import {inflateSync,deflateSync,crc32} from 'node:zlib';
import {grainRect,GRAIN_TILE_PX} from '../src/gui/views/grainRects.ts';
import {mapFor} from '../src/data/mapGraph.ts';

export function readGray(path){
  const d=readFileSync(path);let i=8,w=0,h=0;const idat=[];
  while(i<d.length){
    const n=d.readUInt32BE(i),type=d.toString('latin1',i+4,i+8),body=d.subarray(i+8,i+8+n);
    if(type==='IHDR'){w=body.readUInt32BE(0);h=body.readUInt32BE(4);if(body[8]!==8||body[9]!==0||body[12]!==0)throw Error('Serve un PNG in scala di grigi a 8 bit non interlacciato');}
    if(type==='IDAT')idat.push(body);
    i+=12+n;
  }
  const raw=inflateSync(Buffer.concat(idat)),px=Buffer.alloc(w*h);
  for(let y=0;y<h;y++){
    const f=raw[y*(w+1)],row=raw.subarray(y*(w+1)+1,(y+1)*(w+1)),out=px.subarray(y*w,(y+1)*w),up=y?px.subarray((y-1)*w,y*w):Buffer.alloc(w);
    for(let x=0;x<w;x++){
      const a=x?out[x-1]:0,b=up[x],c=x?up[x-1]:0;
      const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);
      const pred=f===0?0:f===1?a:f===2?b:f===3?(a+b)>>1:(pa<=pb&&pa<=pc?a:pb<=pc?b:c);
      out[x]=(row[x]+pred)&255;
    }
  }
  return {w,h,px};
}
function chunk(type,body){
  const head=Buffer.alloc(8);head.writeUInt32BE(body.length,0);head.write(type,4,'latin1');
  const crc=Buffer.alloc(4);crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4),body]))>>>0,0);
  return Buffer.concat([head,body,crc]);
}
function encodeGray(w,h,pixel){
  const raw=Buffer.alloc(h*(w+1));
  for(let y=0;y<h;y++){raw[y*(w+1)]=0;for(let x=0;x<w;x++)raw[y*(w+1)+1+x]=pixel(x,y);}
  const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(w,0);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=0;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
export function grainTerritories(){return mapFor({antarctica:true}).territories;}
export function buildGrain(tilePath='public/art/territory-ink.png'){
  const tile=readGray(tilePath);
  if(tile.w!==GRAIN_TILE_PX||tile.h!==GRAIN_TILE_PX)throw Error('Dimensioni della trama inattese');
  return grainTerritories().map(t=>{
    const r=grainRect(t.path);
    return {id:t.id,png:encodeGray(r.pw,r.ph,(x,y)=>tile.px[((r.py+y)%GRAIN_TILE_PX)*GRAIN_TILE_PX+(r.px+x)%GRAIN_TILE_PX])};
  });
}
if(import.meta.url===`file://${process.argv[1]}`){
  const dir='public/art/grain';
  rmSync(dir,{recursive:true,force:true});mkdirSync(dir,{recursive:true});
  for(const {id,png} of buildGrain())writeFileSync(`${dir}/${id}.png`,png);
  console.log(`${readdirSync(dir).length} trame scritte in ${dir}`);
}
