/**
 * Where each territory's grain image sits on the board.
 *
 * The printed grain (public/art/territory-ink.png: 576 px for 384 map units,
 * tiled from the origin) is cut into one image per territory, covering the
 * territory's exact outline bounds rounded outwards to whole grain pixels.
 * Keeping each image as small as its territory matters: the territory group's
 * bounding box (focus ring, tap highlight) must stay the territory's own.
 * scripts/make-board-grain.mjs writes the images from these same rectangles.
 */
export const GRAIN_PX_PER_UNIT=1.5;
export const GRAIN_TILE_PX=576;

/** Tight bounds of an absolute M/L/Q/Z path, as SVG getBBox() measures it. */
export function pathBounds(d:string){
  const tokens=d.match(/[MLQZ]|-?\d*\.?\d+(?:e-?\d+)?/gi)??[];
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity,cx=0,cy=0,sx=0,sy=0,i=0,cmd='';
  const add=(x:number,y:number)=>{if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;};
  const num=()=>Number(tokens[i++]);
  const extreme=(a:number,b:number,c:number)=>{const den=a-2*b+c;if(!den)return null;const t=(a-b)/den;return t>0&&t<1?t:null;};
  const quad=(a:number,b:number,c:number,t:number)=>(1-t)*(1-t)*a+2*t*(1-t)*b+t*t*c;
  while(i<tokens.length){
    if(/^[A-Za-z]$/.test(tokens[i]))cmd=tokens[i++].toUpperCase();
    if(cmd==='M'){cx=num();cy=num();sx=cx;sy=cy;add(cx,cy);cmd='L';}
    else if(cmd==='L'){cx=num();cy=num();add(cx,cy);}
    else if(cmd==='Q'){
      const qx=num(),qy=num(),ex=num(),ey=num();
      const tx=extreme(cx,qx,ex),ty=extreme(cy,qy,ey);
      if(tx!==null)add(quad(cx,qx,ex,tx),quad(cy,qy,ey,tx));
      if(ty!==null)add(quad(cx,qx,ex,ty),quad(cy,qy,ey,ty));
      add(ex,ey);cx=ex;cy=ey;
    }
    else if(cmd==='Z'){cx=sx;cy=sy;}
    else throw Error('Comando di percorso non previsto: '+cmd);
  }
  return {x0,y0,x1,y1};
}

/** The grain image rectangle: outline bounds snapped outwards to grain pixels. */
export function grainRect(d:string){
  const b=pathBounds(d),s=GRAIN_PX_PER_UNIT;
  const px=Math.floor(b.x0*s+1e-9),py=Math.floor(b.y0*s+1e-9),pw=Math.ceil(b.x1*s-1e-9)-px,ph=Math.ceil(b.y1*s-1e-9)-py;
  return {px,py,pw,ph,x:px/s,y:py/s,width:pw/s,height:ph/s};
}
