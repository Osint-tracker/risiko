import type {ContinentId,Territory} from '../../data/mapGraph.ts';
import {escapeHtml,territoryColors} from '../art.ts';
import {grainRect} from './grainRects.ts';

// Short, centred lines follow the printed board, including its Italian place names.
const printedLines: Record<string, readonly string[]> = {
 'Territori del Nord Ovest': ['Territori del', 'Nord Ovest'],
 'Quebec': ['Québec'],
 'Nuova Guinea': ['Nuova Guinea'],
 'Stati Uniti Occidentali': ['Stati Uniti', 'Occidentali'],
 'Stati Uniti Orientali': ['Stati Uniti', 'Orientali'],
 'Africa del Nord': ['Africa', 'del Nord'],
 'Africa del Sud': ['Africa', 'del Sud'],
};
// Letter and outline inks follow the print families; each also picks up its local land tint.
const continentInks: Record<ContinentId,readonly [string,string]> = {
 na:['#fff1dc','#733424'], sa:['#e5fbf8','#204f58'], eu:['#fff0f6','#4e274b'],
 af:['#fff0ce','#683225'], as:['#f1f6df','#233b27'], oc:['#fff2f5','#772b4f'],
 an:['#e7f9ff','#2f4b65']
};
export function territoryName(t:Territory,landColor:string){
 const lines=printedLines[t.name]??t.name.split(' ');
 const [letter,outline]=continentInks[t.continent];
 // Southern Europe's upper edge shares a narrow space with Northern Europe's counter.
 const x=t.name==='Europa Meridionale'?t.x+26:t.x;
 const baseline=t.y-13;
 const spans=lines.map((line,i)=>
   `<tspan x="${x}" y="${baseline-(lines.length-1-i)*6.9}">${escapeHtml(line.toLocaleUpperCase('it'))}</tspan>`
 );
 return `<text class="territory-name" aria-label="${escapeHtml(t.name)}" fill="${letter}" stroke="${outline}" style="--letter:${letter};--outline:${outline};--land-ink:${escapeHtml(landColor)}">${spans.join('')}</text>`;
}

// The grain is a plain image per territory (scripts/make-board-grain.mjs), cut
// to the territory's own bounds and clipped to its outline. A <pattern> fill
// looks the same but Chrome re-rasterizes its tile for every territory on every
// frame of pan, zoom or animation, which made the printed board stutter. The
// image must not outgrow the territory: its bounds are the group's focus ring
// and tap highlight.
export function grainClips(territories:readonly Territory[]){
 return `<defs>${territories.map(t=>`<clipPath id="grain-${t.id}"><path d="${t.path}"/></clipPath>`).join('')}</defs>`;
}
export function grain(t:Territory){
 const r=grainRect(t.path);
 return `<g class="printed-grain" clip-path="url(#grain-${t.id})" pointer-events="none"><image x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" href="./art/grain/${t.id}.png"/></g>`;
}
// The triangle texture fades with the depth of the sea. It used to be a 12×10
// tile behind a full-board luminance mask (two offscreen layers on every
// repaint); a tile as tall as the board carries the same fade in the fill
// itself (gray luminance #aaa/black/#444/white → opacity .667/0/.267/1).
const triangleRows=(height:number)=>Math.ceil(height/10);
const triangleColumn=(height:number)=>Array.from({length:triangleRows(height)},(_,k)=>`M1 ${2+10*k}l3 5 3-5zm6 6 2-4 2 4z`).join('');
export function ocean(height:number){
 return `<defs>
 <linearGradient id="ocean" x2="0%" y2="100%"><stop stop-color="#171f29"/><stop offset=".37" stop-color="#053445"/><stop offset=".57" stop-color="#087d91"/><stop offset=".8" stop-color="#074556"/><stop offset="1" stop-color="#101e2b"/></linearGradient>
 <pattern id="ocean-grid" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0H0V30" fill="none" stroke="#c2edf0" opacity=".14"/></pattern>
 <linearGradient id="triangle-fade" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${height}"><stop stop-color="#40bbd4" stop-opacity=".6667"/><stop offset=".45" stop-color="#40bbd4" stop-opacity="0"/><stop offset=".68" stop-color="#40bbd4" stop-opacity=".2667"/><stop offset="1" stop-color="#40bbd4"/></linearGradient>
 <pattern id="triangles" width="12" height="${triangleRows(height)*10}" patternUnits="userSpaceOnUse"><path d="${triangleColumn(height)}" fill="url(#triangle-fade)" opacity=".22"/></pattern>
 </defs><rect x="-4000" y="-4000" width="9200" height="9200" fill="#101e2b"/><rect width="1240" height="${height}" fill="url(#ocean)"/><rect width="1240" height="${height}" fill="url(#triangles)"/><rect width="1240" height="${height}" fill="url(#ocean-grid)"/>
 <g aria-hidden="true" class="water-names" pointer-events="none"><text x="475" y="335">OCEANO ATLANTICO</text><text x="811" y="468">OCEANO INDIANO</text><text x="1015" y="359">PACIFICO</text></g>`;
}
export function legend(continents:readonly {id:string;name:string;bonus:number}[],territories:readonly Territory[]){
 return `<g class="board-legend" pointer-events="none" transform="translate(196 482)"><rect width="115" height="${24+continents.length*17}" rx="4" fill="#122535" stroke="#6290a0"/><text x="7" y="14">CONTINENTE · BONUS</text>${continents.map((c,i)=>`<g transform="translate(6 ${20+i*17})"><rect width="103" height="14" rx="2" fill="${territoryColors[territories.find(t=>t.continent===c.id)!.id]}"/><text x="4" y="10">${c.name.toUpperCase()}</text><text x="85" y="10">+${c.bonus}</text></g>`).join('')}</g>`;
}
