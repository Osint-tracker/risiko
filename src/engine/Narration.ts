import {mapFor} from '../data/mapGraph.ts';
import type {GameState} from './types.ts';

/**
 * Short, varied lines that explain what the bots did between two of the human's turns.
 * Facts come only from public events and the board, as a spectator would see them.
 * Not every bot comments every turn: salience decides the chance, and recent lines are not repeated.
 */
type Continent = {nome: string; il: string; del: string; in: string; sul: string};
const continentWords: Record<string, Continent> = {
  na: {nome: 'Nord America', il: 'il Nord America', del: 'del Nord America', in: 'in Nord America', sul: 'sul Nord America'},
  sa: {nome: 'Sud America', il: 'il Sud America', del: 'del Sud America', in: 'in Sud America', sul: 'sul Sud America'},
  eu: {nome: 'Europa', il: "l'Europa", del: "dell'Europa", in: 'in Europa', sul: "sull'Europa"},
  af: {nome: 'Africa', il: "l'Africa", del: "dell'Africa", in: 'in Africa', sul: "sull'Africa"},
  as: {nome: 'Asia', il: "l'Asia", del: "dell'Asia", in: 'in Asia', sul: "sull'Asia"},
  oc: {nome: 'Oceania', il: "l'Oceania", del: "dell'Oceania", in: 'in Oceania', sul: "sull'Oceania"},
  an: {nome: 'Antartide', il: "l'Antartide", del: "dell'Antartide", in: 'in Antartide', sul: "sull'Antartide"},
};

export const narrationLines: Record<string, string[]> = {
  eliminate: [
    '{bot} elimina {victim} dal tavolo.',
    '{victim} esce di scena per mano di {bot}.',
    '{bot} chiude i conti con {victim}.',
    '{bot} toglie di mezzo {victim} e ne raccoglie le carte.',
    'Fine corsa per {victim}: {bot} non perdona.',
    '{bot} cancella {victim} dalla mappa.',
    'Ultimo territorio di {victim} caduto: firma di {bot}.',
    '{bot} fa piazza pulita di {victim}.',
  ],
  breakYou: [
    '{bot} ti spezza {il}.',
    '{bot} entra {in} e ti toglie il bonus.',
    'Addio bonus: {bot} ha rotto il tuo controllo {del}.',
    '{bot} manda all\'aria il tuo dominio {sul}.',
    '{bot} ti sfila il bonus {del} da sotto il naso.',
    'Il tuo bonus {del} non c\'è più: firma di {bot}.',
    '{bot} apre una breccia {in}.',
    '{bot} non ti lascia tenere {il}.',
    'Brutta notizia {in}: {bot} ti ha rotto il continente.',
  ],
  complete: [
    '{bot} completa {il}.',
    '{bot} mette le mani {sul}: bonus in arrivo.',
    '{bot} chiude {il} e incassa il bonus.',
    '{Il} è di {bot}.',
    '{bot} si prende {il}. Occhio al bonus.',
    'Mossa da manuale: {bot} completa {il}.',
    '{bot} pianta l\'ultima bandiera {in}.',
    'Da questo giro {bot} riscuote il bonus {del}.',
    '{bot} festeggia: il bonus {del} è suo.',
  ],
  contain: [
    '{bot} ti tiene d\'occhio: sei tu il giocatore da fermare.',
    '{bot} ti considera il favorito e ti attacca.',
    '{bot} ha capito chi comanda: punta su di te.',
    'Sei in testa, e {bot} lo sa.',
    '{bot} prova a frenare la tua corsa.',
    '{bot} fa muro contro di te.',
    '{bot} lascia perdere gli altri: il bersaglio sei tu.',
    'Per {bot} il pericolo numero uno sei tu.',
    '{bot} cerca di rallentarti prima che sia tardi.',
    'Troppo vantaggio, secondo {bot}: ti attacca.',
    '{bot} non vuole lasciarti scappare.',
  ],
  siege: [
    '{bot} assedia {il}.',
    '{bot} stringe d\'assedio {il}.',
    '{bot} ammassa carri a {terr}: punta a chiudere {il}.',
    '{bot} prepara l\'assalto finale {sul}.',
    'A {terr} cresce una torre di carri: {bot} vuole {il}.',
    '{bot} accumula forze per completare {il}.',
    '{bot} non molla {il}: rinforzi tutti su {terr}.',
    '{bot} sente odore di bonus {in}.',
    'Pazienza e carri: {bot} cinge d\'assedio {il}.',
    '{bot} si prepara al colpo decisivo {sul}.',
  ],
  rampage: [
    '{bot} dilaga: {n} territori conquistati.',
    '{bot} è inarrestabile, {n} conquiste in un turno.',
    'Turno da ricordare per {bot}: {n} territori.',
    '{bot} avanza a valanga.',
    '{bot} sfonda su più fronti.',
    '{n} bandiere nuove per {bot}.',
    '{bot} non si ferma più: {n} conquiste.',
  ],
  hitYou: [
    '{bot} ti strappa {terr}.',
    '{bot} si prende {terr}.',
    '{terr} cade nelle mani di {bot}.',
    '{bot} sfonda a {terr}.',
    '{bot} ti porta via {terr}.',
    '{bot} ti colpisce a {terr}.',
    'Perdi {terr}: è stato {bot}.',
    '{bot} piazza la sua bandiera su {terr}.',
    '{bot} approfitta di un varco a {terr}.',
  ],
  breakOther: [
    '{bot} rompe il bonus di {victim} {in}.',
    '{bot} toglie {il} a {victim}.',
    '{victim} perde {il}: merito di {bot}.',
    '{bot} non lascia respirare {victim} {in}.',
    '{bot} manda in fumo il bonus {del} di {victim}.',
    'Colpo basso di {bot}: {victim} perde il controllo {del}.',
  ],
  crash: [
    '{bot} si schianta contro {terr}.',
    '{terr} resiste: {bot} perde {n} carri.',
    'Assalto a vuoto per {bot} su {terr}.',
    '{bot} ci prova su {terr}, ma i dadi dicono di no.',
    '{bot} lascia sul campo {n} carri a {terr}.',
    'Brutto turno per {bot}: {terr} non cade.',
    '{terr} tiene botta contro {bot}.',
    'I dadi voltano le spalle a {bot} su {terr}.',
  ],
  tris: [
    '{bot} cala un tris da {n} carri.',
    '{bot} gioca le carte: +{n} rinforzi.',
    'Tris per {bot}: {n} carri freschi.',
    '{bot} incassa {n} carri con le carte.',
    '{bot} tira fuori un tris pesante.',
    'Carte in tavola: {bot} ottiene {n} rinforzi.',
  ],
  prepare: [
    '{bot} ammassa carri a {terr}, al tuo confine.',
    'Movimenti sospetti a {terr}: {bot} rinforza.',
    '{bot} prepara qualcosa a {terr}.',
    '{terr} si riempie di carri di {bot}.',
    '{bot} schiera {n} carri a {terr}.',
    'Attenzione a {terr}: {bot} si sta rinforzando.',
  ],
  skirmish: [
    '{bot} regola i conti con {victim}.',
    '{bot} e {victim} se le danno di santa ragione.',
    '{bot} approfitta di {victim} a {terr}.',
    '{bot} toglie {terr} a {victim}.',
    'Scintille tra {bot} e {victim}.',
    '{bot} punta {victim}, non te.',
  ],
  digIn: [
    '{bot} si trincera a {terr}.',
    '{bot} resta in difesa.',
    '{bot} preferisce aspettare.',
    '{bot} fortifica i confini e non attacca.',
    'Turno tranquillo per {bot}: solo rinforzi.',
    '{bot} rinforza {terr} e attende.',
    '{bot} studia la mappa e non si sbilancia.',
    'Nessun attacco da {bot}: sta preparando qualcosa?',
    '{bot} conta i carri e aspetta il momento giusto.',
  ],
  incursore: ['{bot} cerca un varco.', '{bot} sonda i confini.', '{bot} punta i bonus altrui.', '{bot} fiuta un punto debole.', '{bot} studia le difese dei vicini.', '{bot} aspetta il momento di colpire.', '{bot} tiene d\'occhio le frontiere sguarnite.'],
  conquistatore: ['{bot} pensa in grande: continenti interi.', '{bot} costruisce il suo impero un territorio alla volta.', '{bot} consolida le sue terre.', '{bot} sogna un intero continente.', '{bot} allarga i confini, piano piano.', '{bot} prepara il prossimo bonus.', '{bot} non si accontenta di poco.'],
  stratega: ['{bot} segue il suo piano, senza fretta.', '{bot} pensa all\'obiettivo.', '{bot} muove poco, ma ragiona molto.', '{bot} non scopre le sue carte.', '{bot} lavora sottotraccia.', '{bot} pesa ogni rischio.', '{bot} pensa già al prossimo giro.'],
  equilibrato: ['{bot} bilancia attacco e difesa.', '{bot} gioca sul sicuro.', '{bot} misura ogni mossa.', '{bot} tiene i conti in ordine.', '{bot} non lascia nulla al caso.', '{bot} resta in attesa.', '{bot} rinforza senza strafare.'],
};

const salience: Record<string, number> = {eliminate: 10, breakYou: 9, complete: 8, contain: 7, siege: 6, rampage: 6, hitYou: 5, breakOther: 5, crash: 4, tris: 3, prepare: 3, skirmish: 2, digIn: 2, flavor: 1};
const recent: string[] = [];

type Fact = {kind: string; words: Record<string, string>};

function fill(template: string, words: Record<string, string>) {
  const text = template.replace(/\{(\w+)\}/g, (_, key: string) => {
    if (key === 'Il') { const v = words.il ?? ''; return v.charAt(0).toUpperCase() + v.slice(1); }
    return words[key] ?? '';
  });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function pick(kind: string, rng: () => number): string {
  const all = narrationLines[kind] ?? [];
  const fresh = all.filter(t => !recent.includes(t));
  const pool = fresh.length ? fresh : all;
  const chosen = pool[Math.floor(rng() * pool.length)];
  recent.push(chosen); if (recent.length > 24) recent.shift();
  return chosen;
}

export function narrateBots(before: GameState, after: GameState, viewer: number, rng: () => number = Math.random): string[] {
  const map = mapFor(after), events = after.log.slice(before.log.length);
  const name = (id: number) => after.players[id]?.name ?? '';
  const terr = (id: number) => map.territories[id]?.name ?? '';
  const members = map.continents.map(c => map.territories.filter(t => t.continent === c.id).map(t => t.id));
  const holder = (board: GameState['board'], ci: number) => { const ids = members[ci]; const o = board[ids[0]].owner; return ids.every(id => board[id].owner === o) ? o : -1; };
  const counts = (board: GameState['board']) => { const n = after.players.map(() => 0); for (const c of board) n[c.owner]++; return n; };
  const start = counts(before.board);
  const others = start.filter((_, id) => id !== viewer);
  const humanLeads = start[viewer] >= 15 && start[viewer] >= 1.25 * Math.max(...others);
  const lines: string[] = [];
  const order = [...new Set(events.map(e => e.player))].filter(id => !after.players[id].human);
  for (const bot of order) {
    const mine = events.filter(e => e.player === bot);
    const dice = mine.filter(e => e.type === 'onDiceRolled');
    const conquests = mine.filter(e => e.action === 'conquer');
    const placed = new Map<number, number>();
    for (const e of mine) if (e.action === 'reinforce' && e.territory !== undefined) placed.set(e.territory, (placed.get(e.territory) ?? 0) + (e.count ?? 1));
    const totalPlaced = [...placed.values()].reduce((a, b) => a + b, 0);
    const words = {bot: name(bot)};
    const facts: Fact[] = [];
    // Eliminations in this window, credited to the bot that took the last territory.
    for (const p of after.players) if (p.eliminated && !before.players[p.id].eliminated && conquests.some(e => before.board[e.to ?? -1]?.owner === p.id)) facts.push({kind: 'eliminate', words: {...words, victim: p.id === viewer ? 'te' : p.name}});
    // Continents broken or completed.
    map.continents.forEach((c, ci) => {
      const cw = continentWords[c.id] ?? continentWords.an, was = holder(before.board, ci), now = holder(after.board, ci);
      const touched = conquests.some(e => members[ci].includes(e.to ?? -1));
      if (was >= 0 && was !== bot && now !== was && touched) facts.push({kind: was === viewer ? 'breakYou' : 'breakOther', words: {...words, ...cw, victim: name(was)}});
      if (now === bot && was !== bot) facts.push({kind: 'complete', words: {...words, ...cw}});
    });
    const fromHuman = conquests.filter(e => before.board[e.to ?? -1]?.owner === viewer);
    const onHuman = dice.filter(e => e.defender === viewer).length;
    if (humanLeads && onHuman >= 2) facts.push({kind: 'contain', words});
    // Siege: most of the reserve on one front next to a continent the bot nearly owns.
    const [stack, stackCount] = [...placed.entries()].sort((a, b) => b[1] - a[1])[0] ?? [-1, 0];
    if (stack >= 0 && stackCount >= 4 && stackCount >= totalPlaced * .7) {
      const near = map.territories[stack].neighbors.filter(n => after.board[n].owner !== bot);
      const goal = map.continents.findIndex((c, ci) => { const miss = members[ci].filter(id => after.board[id].owner !== bot); return miss.length > 0 && miss.length <= 2 && miss.some(id => near.includes(id)); });
      if (goal >= 0) facts.push({kind: 'siege', words: {...words, ...(continentWords[map.continents[goal].id] ?? continentWords.an), terr: terr(stack)}});
      else if (near.some(n => after.board[n].owner === viewer)) facts.push({kind: 'prepare', words: {...words, terr: terr(stack), n: String(stackCount)}});
    }
    if (conquests.length >= 4) facts.push({kind: 'rampage', words: {...words, n: String(conquests.length)}});
    if (fromHuman.length) facts.push({kind: 'hitYou', words: {...words, terr: terr(fromHuman[fromHuman.length - 1].to!)}});
    const lost = dice.reduce((n, e) => n + (e.losses?.[0] ?? 0), 0);
    if (!conquests.length && lost >= 5) {
      const target = dice.map(e => e.to!).sort((a, b) => dice.filter(e => e.to === b).length - dice.filter(e => e.to === a).length)[0];
      facts.push({kind: 'crash', words: {...words, terr: terr(target), n: String(lost)}});
    }
    const tris = mine.find(e => e.action === 'exchange');
    if (tris && (tris.count ?? 0) > 0) facts.push({kind: 'tris', words: {...words, n: String(tris.count)}});
    const fromBots = conquests.filter(e => { const o = before.board[e.to ?? -1]?.owner; return o !== undefined && o !== viewer && o !== bot; });
    if (fromBots.length && !fromHuman.length) facts.push({kind: 'skirmish', words: {...words, victim: name(before.board[fromBots[0].to!].owner), terr: terr(fromBots[0].to!)}});
    if (!dice.length && stack >= 0) facts.push({kind: 'digIn', words: {...words, terr: terr(stack)}});
    if (!facts.length) facts.push({kind: 'flavor', words});
    facts.sort((a, b) => salience[b.kind] - salience[a.kind]);
    const top = facts[0], weight = salience[top.kind];
    const chance = weight >= 8 ? .9 : weight >= 5 ? .65 : weight >= 3 ? .45 : .25;
    if (rng() >= chance) continue;
    const kind = top.kind === 'flavor' ? (after.players[bot].botPolicy?.personality ?? 'equilibrato') : top.kind;
    lines.push(fill(pick(kind, rng), top.words));
    const second = facts[1];
    if (second && salience[second.kind] >= 7 && rng() < .3) lines.push(fill(pick(second.kind, rng), second.words));
    if (lines.length >= 3) break;
  }
  return lines.slice(0, 3);
}

/** For tests: forget which lines were used recently. */
export function resetNarrationMemory() { recent.length = 0; }
