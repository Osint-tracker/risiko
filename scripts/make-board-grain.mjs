// Builds public/art/territory-ink-map.png: the printed-board grain tile
// (public/art/territory-ink.png, 576 px = 384 map units) repeated over the area
// the territories cover, so the board paints it as one image instead of a
// pattern that Chrome re-rasterizes for every territory on every frame.
// The tiling is exact: each output pixel is a copy of a tile pixel, with the
// same phase as <pattern patternUnits="userSpaceOnUse" width="384"> at (0,0).
import {readFileSync,writeFileSync} from 'node:fs';
import {inflateSync,deflateSync,crc32} from 'node:zlib';

export const GRAIN_MAP={x:192,y:48,width:864,height:752};
const PX_PER_UNIT=1.5,TILE=576;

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
export function buildGrainMap(tilePath='public/art/territory-ink.png'){
  const tile=readGray(tilePath);
  if(tile.w!==TILE||tile.h!==TILE)throw Error('Dimensioni della trama inattese');
  const W=GRAIN_MAP.width*PX_PER_UNIT,H=GRAIN_MAP.height*PX_PER_UNIT,ox=GRAIN_MAP.x*PX_PER_UNIT,oy=GRAIN_MAP.y*PX_PER_UNIT;
  const raw=Buffer.alloc(H*(W+1));
  for(let y=0;y<H;y++){
    const src=((oy+y)%TILE)*TILE;raw[y*(W+1)]=0;
    for(let x=0;x<W;x++)raw[y*(W+1)+1+x]=tile.px[src+(ox+x)%TILE];
  }
  const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(W,0);ihdr.writeUInt32BE(H,4);ihdr[8]=8;ihdr[9]=0;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
if(import.meta.url===`file://${process.argv[1]}`){
  writeFileSync('public/art/territory-ink-map.png',buildGrainMap());
  console.log('public/art/territory-ink-map.png aggiornato');
}
