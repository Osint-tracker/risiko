import {combatDock,moveDock} from './views/CombatDock.ts';
import {cardsView} from './views/CardsView.ts';
import {boardMap,boardMapParts,joinMapParts,type BoardMapParts,type MapTargets} from './views/BoardMap.ts';
import {patchElement} from './patchElement.ts';
import {resolveMapPointers} from './mapPointer.ts';
import {bindMapGestures} from './mapGestures.ts';
import {tutorialSteps} from '../engine/Tutorial.ts';
import {profileView,profileExperience} from './views/ProfileView.ts';
import {replayBody} from './views/ReplayView.ts';
import {resultsView} from './views/ResultsView.ts';
import {icon,decorateIcons} from './Icons.ts';
import {homeView} from './views/HomeView.ts';
import {setupView,participants} from './views/SetupView.ts';
import {boardView,speedButton} from './views/BoardView.ts';
import {slotsView,profilesView,scenariosView,editorView,type SlotView} from './views/LibraryView.ts';
import {seedNumber,matchCode,readMatchCode} from '../services/MatchCode.ts';
import {scenarioFrom,curatedScenarios,scenarioGame,type Scenario} from '../services/Scenarios.ts';
import type {LocalProfile} from '../services/StorageService.ts';
import {conquestEstimate} from '../ai/Strategy.ts';
import {initWebApp,redirectForApple,webStatus,installWebApp,updateWebApp,sendWebOrientation} from '../pwa/client.ts';
import {isNativeApp,isAppleMobile,rotationAssistance} from '../pwa/platform.ts';
import {parseBackup,MAX_BACKUP_BYTES,type Backup} from '../services/Backup.ts';
import {setGameOrientation} from './orientation.ts';
import {seaRoute} from './mapGeometry.ts';
import {conquestOdds} from '../ai/BotAI.ts';
import {tournamentStats} from '../services/TournamentStats.ts';
import {readLocalSnapshot,writeLocalSnapshot,clearLocalSnapshot} from '../services/LocalSnapshot.ts';
import {loadSettings,saveSettings,type Preferences} from '../services/Settings.ts';
import {GameAudio} from './AudioService.ts';
import {botPolicy,policyOptions} from '../ai/policy.ts';
import { allTerritories as territories, objectives, allCards as cards, colors, mapFor } from '../data/mapGraph.ts';
import { canAttack, moveBounds, validTris, exchangeValue } from '../engine/RisikoRulesEngine.ts';
import type { GameView, Command, GameConfig } from '../engine/types.ts';
import {tankModel,armyBadge,armyToken, counterFontSize, tankShape, territoryColors, cardFace, objectiveMap, dieMarkup} from './art.ts';
import {playTransition, positionPanel, bindPanelDrag} from './effects.ts';
import type {Transition} from '../engine/presentation.ts';
import type { Profile } from '../services/StorageService.ts';
const escape = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
} as Record<string, string>)[c]);
const phases = ['Rinforzi', 'Attacco', 'Spostamento', 'Fine turno'];
const phaseNames: Record<string, string> = {
  SETUP_PLACEMENT: 'Piazzamento iniziale',
  TRIS_EXCHANGE: 'Cambio tris',
  REINFORCEMENT: 'Rinforzi',
  ATTACK: 'Attacco',
  POST_CONQUEST_MOVE: 'Territorio conquistato',
  FORTIFY: 'Spostamento strategico',
  CARD_DRAW: 'Pesca carta',
  SDADATA_CHECK: 'Sdadata',
  GAME_OVER: 'Partita conclusa'
};
const levelNames: Record<string, string> = {
  facile: 'Facile',
  medio: 'Medio',
  difficile: 'Difficile',
  survival: 'Survival',
  casuale: 'Casuale · Blind',
  '?': '?'
};
const tank = '<path d="M2 10h26l-3-5h-7V2h-7v3H7zM4 12h22a4 4 0 010 8H4a4 4 0 010-8zm1 3a1.5 1.5 0 100 3 1.5 1.5 0 000-3zm7 0a1.5 1.5 0 100 3 1.5 1.5 0 000-3zm7 0a1.5 1.5 0 100 3 1.5 1.5 0 000-3zM16 3h17v3H16z"/>';
const tankIcon = `<svg viewBox="0 0 50 36" class="tank-icon" aria-hidden="true">${tankModel('currentColor')}</svg>`;
const duration = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
export function mountGame(root: HTMLElement): () => void {
  if(redirectForApple())return ()=>{};
  const sounds=new GameAudio();
  const sound=(kind='tap')=>kind==='battle'?sounds.clash():sounds.tap();
  let strategyBot=0;
  let inspected:number|null=null,inspectedPlayer=0;
  let resumeRequested=false;
  let tutorialDone=false,turnSummary:string[]|null=null,turnVoice:string[]=[];
  const remembered=loadSettings();
  let prefs:Preferences=remembered.preferences;
  const prefInfo=new Set<string>();
  let adviceLines:string[]|null=null;
  let profileCategory='solo',replayIndex=0;
  let seedOpen=false,selectedProfile='local',animationFilter:string=prefs.animationFilter,mapLayer='standard';
  let localProfiles:LocalProfile[]=[],slots:SlotView[]=[],scenarios:Scenario[]=[],editingScenario:Scenario|null=null,editorTerritory=0;
  let privacy:{player:number;name:string;color:string;token:string}|null=null;
  const viewer=()=>state?.viewer??0;

  let backupURL='',backupText='',importText='',importPreview:Backup|null=null;
  const backupFilename=()=>`risiko-backup-${new Date().toISOString().slice(0,10)}.json`;
  let objectiveExpanded=false,blitzStop=3;
  let localSaveWarning=false;
  const worker = new Worker(new URL('../engine/server.worker.ts', import.meta.url), {
    type: 'module'
  });
  let state: GameView | null = null,
    profile: Profile = {
      name: 'Comandante',
      results: []
    },
    screen = 'home',
    ready = false,
    hasGame = false;
  let showNames = prefs.showNames;
  let placementCount = 1;
  let lastPresentedId = '';
  let dialogMarkup = '';
  let dialogModal: string | null = null;
  let dialogExit: ReturnType<typeof setTimeout> | null = null;
  const consulting = () => ['cards','objective','game-menu','audio','rules','player-info','advice'].includes(modal??'');
  let panelKey = '';
  let panelPosition: {x:number;y:number} | null = null;
  let presenting: Transition | null = null;
  let cancelEffects: (() => void) | null = null;
  let blitzTimer: ReturnType<typeof setTimeout> | null = null;
  function cancelPresentation() {
    sounds.stop();
    cancelEffects?.(); cancelEffects=null; presenting=null;
    if(blitzTimer){clearTimeout(blitzTimer);blitzTimer=null;}
  }
  let selected: number | null = null,
    target: number | null = null,
    modal: string | null = null,
    objectiveView = false,
    showLog = false,
    speed = 1,
    muted = sounds.muted,
    pendingCommand = false,
    blitz = false;
  let config: GameConfig = {
    antarctica: false,
    manualReinforcement:true,
    endMode:'regular',countdownMinutes:45,botSpeed:1,
    players: 4,
    name: 'Comandante',
    difficulties: ['medio', 'medio', 'medio'],
    turnSeconds: 180,
    botPolicies:['equilibrato','stratega','incursore','conquistatore','equilibrato'].map(personality=>botPolicy({personality:personality as never}))
  };
  // Remembered preparation: last choices are kept until changed, also across new games.
  config={...config,...remembered.config,botPolicies:(remembered.config.botPolicies??config.botPolicies!).map(p=>botPolicy(p))};
  speed=config.botSpeed??1;
  const persist=()=>saveSettings(config,{...prefs,animationFilter:animationFilter as Preferences['animationFilter'],showNames});
  let viewport = {
      x: 0,
      y: 0,
      w: 1240,
      h: 690
    },
    moveCount = 1,
    cardSelection: number[] = [],
    lastBattleMessage = '',
    toastTimer: ReturnType<typeof setTimeout> | null = null;
  const send = (data: unknown) => worker.postMessage(data);
  const humanTurn = () => !privacy && !!state && state.active === state.viewer && !state.paused && state.phase !== 'GAME_OVER';
  function command(c: Command) {
    if (!state || presenting || pendingCommand || !humanTurn()) return;
    pendingCommand = true;
    send({
      type: 'COMMAND',actor:state.viewer,
      command: c,
      id: crypto.randomUUID(),
      revision: state.revision
    });
    if (!muted && c.type !== 'ATTACK') sound('tap');
  }
  function toast(message: string) {
    const el = root.querySelector<HTMLElement>('#toast');
    if (el) {
      el.textContent = message;
      el.classList.add('visible');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove('visible'), 5000);
    }
  }
  const prefTexts:[keyof Preferences,string,string][]=[
    ['narration','Commenti dei bot','A fine giro, nel riepilogo, una breve frase racconta le mosse più importanti dei bot: assedi, continenti rotti o completati, attacchi contro di te. Non compare sempre, solo quando c’è qualcosa da raccontare, e le frasi cambiano di volta in volta.'],
    ['advisor','Consigliere','Aggiunge il pulsante Consiglio accanto alla plancia: mostra i rinforzi, gli attacchi o lo spostamento che sceglierebbe un bot Medio, usando solo ciò che vedi anche tu.'],
    ['continents','Quadro dei continenti','Nella carta obiettivo, accanto a ogni bonus, mostra quanti territori del continente possiedi e chi lo controlla per intero.'],
    ['borders','Confini a rischio','Mentre piazzi i rinforzi, la barra in basso elenca i tuoi territori che un nemico confinante conquisterebbe più facilmente, con la probabilità.'],
  ];
  function prefRows(){
    return prefTexts.map(([key,label,help])=>{const open=prefInfo.has(key);return `<div class="pref-row"><label class="audio-switch"><input type="checkbox" data-pref="${key}" ${prefs[key]?'checked':''}/> ${label}</label><button class="pref-info ${open?'active':''}" data-pref-info="${key}" aria-expanded="${open}" aria-label="Cos’è: ${label}">${icon('info')}</button></div>${open?`<p class="pref-help">${help}</p>`:''}`;}).join('');
  }
  /** «4/6 · Vega»: territories held by the viewer and who holds the whole continent, if anyone. */
  function continentStatus(id:string){
    if(!state)return '';
    const ids=mapFor(state).territories.filter(t=>t.continent===id).map(t=>t.id),mine=ids.filter(t=>state!.board[t].owner===state!.viewer).length;
    const holder=ids.every(t=>state!.board[t].owner===state!.board[ids[0]].owner)?state.players[state.board[ids[0]].owner]:null;
    return ` · ${mine}/${ids.length}${holder?` · ${holder.id===state.viewer?'tuo':escape(holder.name)}`:''}`;
  }
  /** Own territories an adjacent enemy stack would most likely take, for the optional hint. */
  function bordersAtRisk(){
    if(!state)return '';
    const map=mapFor(state),risks=map.territories.filter(t=>state!.board[t.id].owner===state!.viewer).map(t=>({t,p:Math.max(0,...t.neighbors.filter(n=>state!.board[n].owner!==state!.viewer&&state!.board[n].armies>1).map(n=>conquestOdds(state!.board[n].armies,state!.board[t.id].armies)))})).filter(r=>r.p>=.5).sort((a,b)=>b.p-a.p).slice(0,3);
    return risks.length?` A rischio: ${risks.map(r=>`${r.t.name} ${Math.round(r.p*100)}%`).join(', ')}.`:' Nessun confine a rischio alto.';
  }
  function points() {
    return Math.min(86,state?.players[state.viewer].points ?? 0);
  }
  // Incremental board patch: the mounted SVG is diffed per territory and per
  // label instead of reparsing and walking the whole ~200 KB map on every STATE.
  let mapParts:BoardMapParts|null=null;    // markup currently mounted
  let pendingParts:BoardMapParts|null=null;
  let mapStub=false;                       // emit a placeholder the scene patch skips
  let mapStale=true;                       // effects edited the map outside render
  let mapTargets:MapTargets|null=null;     // values fitMapTargets last applied
  const touchedTokens=new Set<number>();   // labels edited by previewMove
  function mapMarkup(preview=false){
    const context={state,config,viewport,selected,target,modal,inspected,mapLayer,objectiveView,presenting:!!presenting,human:humanTurn(),cardSelection};
    if(preview)return boardMap(context,true);
    const parts=boardMapParts({...context,targets:mapTargets});
    pendingParts=parts;
    return mapStub?'<svg id="world-map" data-map-stub=""></svg>':joinMapParts(parts);
  }
  function syncAttributes(current:Element,next:Element){
    for(const attribute of Array.from(current.attributes))if(!next.hasAttribute(attribute.name)&&!['data-bound','data-hit-scale'].includes(attribute.name))current.removeAttribute(attribute.name);
    for(const attribute of Array.from(next.attributes))if(current.getAttribute(attribute.name)!==attribute.value)current.setAttribute(attribute.name,attribute.value);
  }
  function patchMap(live:SVGSVGElement,parts:BoardMapParts,prev:BoardMapParts){
    const holder=document.createElement('div');
    holder.innerHTML=parts.open+'</svg>';
    syncAttributes(live,holder.firstElementChild!);
    if(prev.head!==parts.head||prev.tail!==parts.tail||prev.territories.length!==parts.territories.length||prev.labels.length!==parts.labels.length){
      holder.innerHTML=joinMapParts(parts);patchElement(live,holder.firstElementChild!);delete live.dataset.hitScale;return;
    }
    const group=document.createElementNS('http://www.w3.org/2000/svg','g');
    const patchPart=(markup:string,attribute:string)=>{
      group.innerHTML=markup;
      const next=group.firstElementChild;
      const current=next&&live.querySelector(`g[${attribute}="${next.getAttribute(attribute)}"]`);
      if(!next||!current)return false;
      patchElement(current,next);return true;
    };
    for(let i=0;i<parts.territories.length;i++)if(parts.territories[i]!==prev.territories[i]&&!patchPart(parts.territories[i],'data-territory')){
      holder.innerHTML=joinMapParts(parts);patchElement(live,holder.firstElementChild!);delete live.dataset.hitScale;return;
    }
    let labelsChanged=false;
    for(let i=0;i<parts.labels.length;i++){
      const touched=touchedTokens.size>0&&touchedTokens.has(Number(/data-token="(\d+)"/.exec(parts.labels[i])?.[1]));
      if(parts.labels[i]===prev.labels[i]&&!touched)continue;
      labelsChanged=true;
      if(!patchPart(parts.labels[i],'data-token')){holder.innerHTML=joinMapParts(parts);patchElement(live,holder.firstElementChild!);delete live.dataset.hitScale;return;}
    }
    // Army badges moved or resized: recompute which names overlap them.
    if(labelsChanged)delete live.dataset.hitScale;
  }
  const header = () => `<header class="portal-header"><button class="portal-brand" data-action="home" aria-label="Menu principale">RisiKo<span>!</span></button><span>TORNEO · OFFLINE</span><button data-action="audio" aria-label="Impostazioni audio">♫</button></header>`;

  function home(){
    const current=state&&state.phase!=='GAME_OVER'?state:null;
    const slot=slots.find(s=>s.phase!=='GAME_OVER');
    const score=current?(current.players.filter(p=>p.human).length===1?points():undefined):slot?.score;
    return homeView(profile.name,ready,hasGame||slots.length>0,isNativeApp(),webStatus.ready,profileExperience(profile),current?.round??slot?.round,score);
  }
  function setup(){return setupView(config,ready,localProfiles,seedOpen);}
  function playerCards() {
    return `<aside class="players-row" aria-label="Giocatori">${state!.order.map(id => {
      const p=state!.players[id];
      return `<button data-player-info="${id}" class="player-card ${id===state!.active?'turn-active':''} ${p.eliminated?'eliminated':''}" style="--player:${p.color}"><div class="player-heading"><span class="player-orb"><span></span></span><div class="player-identity"><strong>${escape(p.name)}</strong><small>${p.eliminated?'ELIMINATO':p.id===state!.viewer?'TU':p.human?'UMANO':`Bot ${levelNames[p.difficulty]} · ${p.botPolicy?.personality??'equilibrato'}`}</small></div>${id===state!.active?'<span class="turn-arrow">▶</span>':''}</div><div class="player-numbers">${p.territoryCount} terr · ${p.totalArmies} carri</div></button>`;
    }).join('')}</aside>`;
  }
  function instructions() {
    if (!state) return '';
    if (state.paused) return 'Partita in pausa';
    if (!humanTurn()) return `${escape(state.players[state.active].name)} sta pianificando la prossima mossa…`;
    switch (state.phase) {
      case 'SETUP_PLACEMENT':
        return `Tocca un tuo territorio per piazzare un carro. Restano ${state.setupBatch} in questa mano.`;
      case 'TRIS_EXCHANGE':
        return 'Puoi cambiare le carte prima di piazzare i rinforzi.';
      case 'REINFORCEMENT':
        return (state.reinforcements?`Tocca i tuoi territori: hai ${state.reinforcements} rinforzi da piazzare.`:'Rinforzi completati. Puoi annullare un piazzamento o iniziare l’attacco.')+(prefs.borders&&state.reinforcements?bordersAtRisk():'');
      case 'ATTACK':
        return selected === null ? 'Scegli un tuo territorio per attaccare.' : 'Tocca un territorio nemico confinante per iniziare la battaglia.';
      case 'FORTIFY':
        return 'Scegli origine e destinazione adiacenti, oppure termina il turno.';
      default:
        return 'Completa lo spostamento obbligatorio.';
    }
  }
  function table(){return boardView(state!,mapMarkup(),playerCards(),instructions(),phaseNames[state!.phase],placementCount,showNames,showLog,speed,animationFilter,pendingCommand,objectiveView,prefs.advisor)+(state!.tutorialStep!==undefined?`<aside class="tutorial-banner"><b>${tutorialSteps[state!.tutorialStep].title}</b><p>${tutorialSteps[state!.tutorialStep].text}</p><button class="primary" data-action="tutorial-next" ${tutorialDone?'':'disabled'}>Continua</button><button data-action="home">Esci dal tutorial</button></aside>`:'');}
  function miniObjective(id: number) { return objectiveMap(id,state?.antarctica===true); }
  function results() {
    return resultsView(state!,replayIndex,{levelNames,duration});
  }
  function profilePage(){return profileView(profile,profileCategory);}
  function modalMarkup() {
    if (!modal || !state && !['rules','replace','strategy','audio','install','backup','import-confirm','slots','profiles','scenarios','editor','seed-confirm'].includes(modal)) return '';
    let content = '',
      cls = '';
    const s = state;
    if(modal==='player-info'&&s){const p=s.players[inspectedPlayer];content=`<h2>${escape(p.name)}</h2><p>${p.human?'Giocatore umano':`Bot ${levelNames[p.difficulty]}`}</p><dl><dt>Territori</dt><dd>${p.territoryCount}</dd><dt>Armate</dt><dd>${p.totalArmies}</dd><dt>Carte in mano</dt><dd>${p.cardCount}</dd><dt>Rinforzi previsti</dt><dd>+${p.nextReinforcements}</dd></dl>`;}
    if(modal==='inspect'&&s&&inspected!==null){const t=mapFor(s).territories[inspected],cell=s.board[inspected];content=`<h2>${escape(t.name)}</h2><p>${escape(s.players[cell.owner].name)} · ${cell.armies} carri</p><p>${objectives[s.players[s.viewer].objective!-1]?.territories.includes(inspected)?t.points:0} punti obiettivo · ${t.points} fuori obiettivo</p><h3>Confini</h3><p>${t.neighbors.map(id=>escape(territories[id].name)).join(' · ')}</p>`;}
    if(modal==='summary'&&turnSummary)content=`<div class="turn-summary"><h2>Riepilogo turno bot</h2>${turnSummary.map(line=>`<p>${escape(line)}</p>`).join('')}${turnVoice.map(line=>`<p class="bot-voice">${escape(line)}</p>`).join('')}<button class="primary full" data-action="summary-continue">Inizia il mio turno</button></div>`;
    if(modal==='advice')content=`<h2>Consiglio</h2>${adviceLines?adviceLines.map(line=>`<p>${escape(line)}</p>`).join('')||'<p>Nessun suggerimento in questa fase.</p>':'<p>Sto valutando la posizione…</p>'}<p class="card-hint">Mosse che sceglierebbe un bot Medio, usando solo ciò che vedi anche tu.</p>`;
    if(modal==='slots')content=slotsView(slots);
    if(modal==='profiles')content=profilesView(localProfiles);
    if(modal==='scenarios')content=scenariosView([...curatedScenarios({...config,participants:participants(config)}),...scenarios]);
    if(modal==='editor'&&editingScenario)content=editorView(editingScenario,editorTerritory);
    if(modal==='seed-confirm')content=`<h2>Applica codice partita?</h2><p>Le impostazioni della preparazione saranno sostituite con quelle incluse nel codice.</p><button class="primary" data-action="seed-confirm">Applica impostazioni</button>`;
    if(modal==='game-menu')content=`<h2>Menu partita</h2><button class="secondary full" data-action="pause">Pausa</button><button class="secondary full" data-action="home">Salva e torna alla Home</button><label>Animazioni<select id="animation-filter">${[['all','Tutte'],['involved','Battaglie contro di me e conquiste'],['summary','Solo riepilogo']].map(([v,l])=>`<option value="${v}" ${animationFilter===v?'selected':''}>${l}</option>`).join('')}</select></label><h3>Aiuti e commenti</h3><div class="pref-list">${prefRows()}</div><button data-action="audio">Audio e vibrazione</button><button data-action="rules">Regole</button><button data-action="backup">Backup</button><p>Seed: ${escape(s?.seedLabel??s?.initialSeed??'non disponibile per questo salvataggio')}</p>`;
    if(modal==='install'){
      content=`<h2>Installa RisiKo</h2><p>${webStatus.ready?'✓ Gioco pronto offline. Puoi avviarlo senza connessione.':webStatus.error?escape(webStatus.error):'Preparazione offline in corso: tieni aperta questa pagina con Internet attivo.'}</p><p>${isAppleMobile()?'In Safari: Condividi → Aggiungi alla schermata Home. Se compare, lascia attivo «Apri come app web». Poi avvia RisiKo dalla nuova icona.':'Usa «Installa app» nel menu del browser, oppure il pulsante qui sotto se disponibile.'}</p><button class="primary" data-action="pwa-install">${isAppleMobile()?'Richiedi conservazione dati':'Installa app / conserva dati'}</button><p>Esporta periodicamente un backup: cancellare i dati del sito elimina partita e statistiche.</p>${isAppleMobile()?`<label class="audio-switch"><input id="web-rotation" type="checkbox" ${rotationAssistance()?'checked':''}/> Rotazione assistita della plancia su iPhone</label><p>La plancia si dispone in orizzontale anche se Safari non può ruotare lo schermo. I menu restano verticali. Se necessario, gira l’iPhone con il lato superiore verso sinistra.</p>`:''}<button class="secondary" data-action="pwa-update">${webStatus.update?'Aggiorna alla nuova versione':'Controlla aggiornamenti'}</button>`;
    }
    if(modal==='backup'){
      content=`<h2>Salvataggi e backup</h2><p>Il file conserva la partita completa e le statistiche. Salvalo in File o iCloud Drive per recuperarlo anche dopo la cancellazione dei dati del sito.</p><button class="primary" data-action="export-backup">Prepara backup</button>${backupURL?`<a class="secondary backup-download" href="${backupURL}" download="${backupFilename()}">Scarica file JSON</a><button class="secondary" data-action="share-backup">Condividi / Salva in File</button>`:''}<label class="backup-picker">Importa un backup<input id="backup-file" type="file" accept=".json,application/json"/></label><p>Prima della sostituzione vedrai un riepilogo. Il file contiene anche gli obiettivi dei bot: conservalo come salvataggio personale.</p>`;
    }
    if(modal==='import-confirm'&&importPreview){
      const b=importPreview;
      content=`<h2>Ripristinare questo backup?</h2><p>${escape(b.profile.name)} · ${escape(new Date(b.createdAt).toLocaleString('it-IT'))}<br>${b.profile.results.length} partite nelle statistiche<br>${b.game?`${b.game.players.length} giocatori · giro ${b.game.round}${b.game.antarctica?' · Antartide':''}`:'Nessuna partita salvata'}</p><p>${b.slots?.length??(b.game?1:0)} slot · ${b.profiles?.length??1} profili · ${b.scenarios?.length??0} scenari. «Aggiungi come copie» conserva i dati attuali e importa nuovi slot e profili. «Sostituisci tutto» sostituisce l’intero archivio in una sola operazione.</p><button class="primary" data-action="merge-import">Aggiungi come copie</button><button class="secondary" data-action="confirm-import">Sostituisci tutto</button><button class="secondary" data-action="backup">Annulla</button>`;
    }
    if(modal==='strategy'){
      const policy=config.botPolicies![strategyBot];cls='strategy-window';
      content=`<h2>Strategia · ${escape(participants(config)[strategyBot===4?0:strategyBot+1]?.name??'Bot')}</h2><p>Le caselle definiscono le priorità di questo bot per la prossima partita. La partita salvata mantiene le strategie scelte al suo avvio.</p><label class="grace-field">Personalità <select id="bot-personality">${['equilibrato','stratega','incursore','conquistatore'].map(personality=>`<option value="${personality}" ${policy.personality===personality?'selected':''}>${personality}</option>`).join('')}</select></label><div class="policy-list">${policyOptions.map(([key,label,hint])=>`<label><input type="checkbox" data-policy="${key}" ${policy[key]?'checked':''}/><span><strong>${label}</strong><small>${hint}</small></span></label>`).join('')}</div><label class="grace-field">Tregua iniziale <select id="grace-rounds">${[0,1,2,3].map(n=>`<option value="${n}" ${policy.graceRounds===n?'selected':''}>${n===0?'Nessuna':n+' giri'}</option>`).join('')}</select></label><p class="policy-note">Durante la tregua il bot difende e rinforza, ma non attacca.</p><div class="policy-actions"><button class="secondary" data-action="policy-all">Applica a tutti</button><button class="text-button" data-action="policy-reset">Ripristina consigliati</button></div>`;
    }
    if(modal==='audio'){
      cls='audio-window';content=`<h2>Audio</h2><label class="audio-switch"><input type="checkbox" id="audio-enabled" ${muted?'':'checked'}/> Effetti sonori</label><label class="audio-switch"><input type="checkbox" id="haptics-enabled" ${sounds.haptics?'checked':''}/> Vibrazione Android</label><label for="audio-volume">Volume</label><input id="audio-volume" type="range" min="0" max="100" value="${Math.round(sounds.volume*100)}"/><button class="primary full" data-action="audio-test">Prova il clash</button><p>Il volume multimediale del telefono deve essere attivo.</p>`;
    }
    if (modal === 'replace') {
      content = '<span class="eyebrow">NUOVA PARTITA</span><h2>Aprire un nuovo tavolo?</h2><p>La partita in corso verrà sostituita. Le statistiche delle partite concluse rimangono salvate.</p><button class="primary full" data-action="confirm-new">Crea il nuovo tavolo</button>';
    }
    if (modal === 'rules') {
      content = '<span class="eyebrow">COME SI GIOCA</span><h2>La strategia, in breve.</h2><div class="rules-copy"><p>Rinforza, attacca, effettua uno spostamento tra territori adiacenti e pesca una carta se hai conquistato almeno un territorio.</p><p>Si attacca e si difende con il massimo dei dadi, fino a tre. Non puoi attaccare con meno dadi del difensore. I pareggi favoriscono la difesa.</p><p>I tris valgono 8, 10 o 12 armate, più 2 per ogni carta territorio posseduta. Puoi conservare fino a 7 carte e schierare fino a 130 carri.</p><p>Conquista il tuo obiettivo per vincere subito. Dal termine del giro 20, la sdadata può chiudere la partita: soglia 4, poi 5, 6 e 7. Con tre conquiste o più non si lancia.</p><p>Gli avversari non possono essere eliminati nei primi quattro giri. Una guarnigione di almeno due carri deve rimanere sui confini nemici quando sposti volontariamente.</p><p>Alla scadenza del turno vengono completati i piazzamenti e i movimenti obbligatori; poi il turno termina. L’app in background mette in pausa la partita.</p><p><b>Modalità Antartide (facoltativa):</b> 44 territori e 46 carte. Antartide Occidentale confina con Argentina e Antartide Orientale; Antartide Orientale confina anche con Africa del Sud e Australia Orientale. Il controllo di entrambe dà +2 armate a turno. I due territori valgono 3 punti ciascuno fuori obiettivo; gli obiettivi Torneo restano da 86 punti. Dotazioni iniziali e mani da tre restano invariate.</p><p><b>Countdown:</b> scegli 30, 45 o 60 minuti (45 predefiniti). Il tempo inizia dopo il piazzamento iniziale; pausa e animazioni non consumano tempo. Alla scadenza vince la classifica a punti, senza Sdadata. RisiKo! resta una vittoria immediata.</p><p><b>Annulla piazzamento:</b> durante i rinforzi puoi annullare i tuoi ultimi piazzamenti fino a premere Inizia attacco. Le decorazioni dei badge a 5, 10 e 12 carri sono solo grafiche: resta il limite di 130 carri per giocatore.</p><p class="muted">Riferimento: il file “RisiKo! Online – Come si gioca” fornito dall’utente, integrato con le regole concordate. Ricostruzione indipendente offline, non affiliata a Spin Master.</p></div>';
    }
    if (modal === 'objective') {
      const o = objectives[s!.players[s!.viewer].objective! - 1];
      content = `<span class="eyebrow">RISERVATO AL COMANDANTE</span><h2>IL TUO OBIETTIVO</h2>${miniObjective(o.id)}<p>Punti attuali: ${points()} / 86</p><div class="continent-bonuses">${mapFor(s!).continents.map(c=>`<span>${c.name} +${c.bonus}${prefs.continents?continentStatus(c.id):''}</span>`).join('')}</div><div class="objective-score"><b>${points()}</b><span>/ 86 punti</span></div><p>Occupa tutti i territori evidenziati per fare RisiKo!</p>${s?.antarctica?'<p class="card-hint">Antartide: +2 rinforzi con entrambi i territori. Valgono 3 punti ciascuno fuori obiettivo; gli obiettivi restano da 86 punti.</p>':''}<button class="primary full" data-action="objective-map">Mostra Punti su Mappa ◎</button><details><summary>Territori dell’obiettivo</summary><p>${o.territories.map(t => `${escape(territories[t].name)} (${territories[t].points})`).join(' · ')}</p></details>`;
    }
    if(modal==='cards'&&s){content=cardsView(s,humanTurn(),cardSelection,pendingCommand);cls='cards-window';}
    if(modal==='combat'&&s&&selected!==null&&target!==null){content=combatDock(s,selected,target,pendingCommand,blitzStop,blitz);cls='combat';}
    if(modal==='move'&&s&&selected!==null&&target!==null){const dock=moveDock(s,selected,target,moveCount);content=dock.content;moveCount=dock.count;cls='move-panel';}
    if(screen!=='table')return `<div class="modal-backdrop menu-sheet"><div class="classic-home portal-route">${header()}<section class="modal ${cls} portal-column" role="dialog" aria-modal="true"><button class="portal-back" data-action="close" aria-label="Chiudi">‹ Indietro</button>${content}</section></div></div>`;
    const floating=modal==='combat'||modal==='move';
    return `<div class="${floating?'floating-wrap':consulting()?'modal-backdrop consultation':'modal-backdrop'}"><section class="modal ${cls} ${floating?'floating-panel':''}" ${modal==='move'?'data-floating':''} role="dialog" aria-modal="${!floating}">${modal==='move'?`<header data-drag-handle>Spostamento · trascina per spostare</header>`:''}${modal==='move'&&s?.phase === 'POST_CONQUEST_MOVE' ? '' : '<button class="close-button" data-action="close" aria-label="Chiudi">×</button>'}${content}</section></div>`;
  }
  function refreshDialogs() {
    const host=root.querySelector<HTMLElement>('#dialogs');
    if(!host)return;
    const markup=presenting&&!consulting()?'':modalMarkup();
    if(markup===dialogMarkup)return;
    if(dialogExit){clearTimeout(dialogExit);dialogExit=null;}
    if(!markup && host.firstElementChild?.classList.contains('consultation') && !state?.paused && screen==='table'){
      dialogMarkup='';dialogModal=null;
      const leaving=host.firstElementChild as HTMLElement;
      // Closing is logical immediately; the remaining 160ms are visual only.
      // Disable the backdrop AND its descendants, including keyboard focus.
      leaving.inert=true;leaving.setAttribute('aria-hidden','true');
      leaving.classList.add('dialog-leaving');
      dialogExit=setTimeout(()=>{if(!dialogMarkup)host.innerHTML='';dialogExit=null;},160);
      return;
    }
    const hand=host.querySelector<HTMLElement>('.hand');
    const scroll=hand?.scrollTop??0;
    // Same window still open (an option toggled, a help shown): keep the reader's place
    // instead of jumping back to the top. Scroll containers precede their content, so
    // their position in document order survives rows added further down.
    const sameDialog=!!markup&&modal===dialogModal;
    const scrolled=sameDialog?Array.from(host.querySelectorAll<HTMLElement>('*')).flatMap((el,i)=>el.scrollTop>0?[{i,tag:el.tagName,cls:el.getAttribute('class'),top:el.scrollTop}]:[]):[];
    const active=document.activeElement as HTMLElement | null;
    const focus=active&&host.contains(active)?active:null;
    const card=focus?.dataset.card??focus?.dataset.removeCard, action=focus?.dataset.action, pref=focus?.dataset.pref, prefHelp=focus?.dataset.prefInfo;
    host.innerHTML=markup;dialogMarkup=markup;dialogModal=markup?modal:null;decorateIcons(host);
    if(scrolled.length){const all=host.querySelectorAll<HTMLElement>('*');for(const s of scrolled){const el=all[s.i];if(el&&el.tagName===s.tag&&el.getAttribute('class')===s.cls)el.scrollTop=s.top;}}
    const newHand=host.querySelector<HTMLElement>('.hand');if(newHand)newHand.scrollTop=scroll;
    if(card!==undefined)host.querySelector<HTMLElement>(`.hand .territory-card[data-card="${card}"]`)?.focus({preventScroll:true});
    else if(action)host.querySelector<HTMLElement>(`[data-action="${action}"]`)?.focus({preventScroll:true});
    else if(pref)host.querySelector<HTMLElement>(`[data-pref="${pref}"]`)?.focus({preventScroll:true});
    else if(prefHelp)host.querySelector<HTMLElement>(`[data-pref-info="${prefHelp}"]`)?.focus({preventScroll:true});
  }
  function previewMove() {
    if(!state || presenting || modal!=='move' || selected===null || target===null)return;
    for(const [id,delta] of [[selected,-moveCount],[target,moveCount]]) {
      const token=root.querySelector<SVGElement>(`[data-token="${id}"]`);
      const number=token?.querySelector<SVGTextElement>('.tank-number');
      if(number){number.textContent=String(state.board[id].armies+delta);number.style.fontSize=`${counterFontSize(state.board[id].armies+delta)}px`;}
      token?.classList.toggle('move-preview',delta!==0);
      if(token)touchedTokens.add(id);
    }
  }
  function render(force=false) {
    if(privacy&&screen==='table'){
      gestures?.dispose();gestures=null;gestureMap=null;
      root.innerHTML=`<main class="privacy-screen" role="dialog" aria-modal="true" aria-labelledby="privacy-title"><i class="privacy-color" style="background:${privacy.color}"></i><h1 id="privacy-title">Turno di ${escape(privacy.name)} — Passa il dispositivo</h1><button class="primary" data-action="reveal">Rivela il mio turno</button></main>`;
      root.querySelector<HTMLButtonElement>('button')?.focus();return;
    }

    const homeScroll=screen==='setup'?root.querySelector<HTMLElement>('.classic-settings')?.scrollTop??0:0;
    if(presenting&&!force){refreshDialogs();return;}
    const key=`${modal}:${selected}:${target}`;
    const oldPanel=root.querySelector<HTMLElement>('.floating-panel');
    if(oldPanel&&panelKey===key){const r=oldPanel.getBoundingClientRect();panelPosition={x:r.left,y:r.top};}
    else if(panelKey!==key)panelPosition=null;
    panelKey=key;
    const routes: Record<string, string> = {
      home: '/app/gui/user/home',
      setup: '/app/gui/user/prepare',
      table: '/app/gui/game/table',
      results: '/app/gui/game/results',
      profile: '/app/gui/profile/local'
    };
    if(screen==='setup')persist();
    // Replace the URL only when the screen actually changes.
    const route='#' + routes[screen];
    if(globalThis.location?.hash!==route)history.replaceState(null, '', route);
    setGameOrientation(screen==='table'?'landscape':'portrait');
    const scene=root.querySelector<HTMLElement>('#scene');
    const oldMap=screen==='table'?scene?.querySelector<SVGSVGElement>('#world-map'):null;
    const incremental=!!(oldMap&&mapParts&&!mapStale&&typeof document.createElementNS==='function');
    pendingParts=null;mapStub=incremental;
    const sceneMarkup=screen === 'home' ? home() : screen === 'setup' ? setup() : screen === 'profile' ? profilePage() : screen === 'results' ? results() : state ? table() : home();
    mapStub=false;
    if(scene){
      if(oldMap&&document.createElement){
        // Morph the mounted scene in place. Detaching the SVG loses pointer
        // capture on Android and can strand the active gesture between frames.
        const next=document.createElement('div');next.id='scene';next.innerHTML=sceneMarkup;
        patchElement(scene,next);
        const live=scene.querySelector<SVGSVGElement>('#world-map');
        if(incremental&&live&&pendingParts){
          if(live.hasAttribute('data-map-stub')){
            // The layout around the board changed shape: mount the map whole.
            const holder=document.createElement('div');holder.innerHTML=joinMapParts(pendingParts);
            live.replaceWith(holder.firstElementChild!);
          }else patchMap(live,pendingParts,mapParts!);
        }else delete oldMap.dataset.hitScale;
      }else scene.innerHTML=sceneMarkup;
      refreshDialogs();
    }
    else {
      dialogMarkup=presenting&&!consulting()?'':modalMarkup();dialogModal=dialogMarkup?modal:null;
      root.innerHTML = `<div class="app-shell"><div id="scene">${sceneMarkup}</div><div id="dialogs">${dialogMarkup}</div><div id="effects" class="effects-layer"></div><div id="toast" role="status" class="toast"></div><div class="portrait-notice"><span>↻</span><h2>Ruota il dispositivo</h2><p>La tua strategia merita tutta la plancia.<br>Gioca in orizzontale.</p></div></div>`;
    }
    mapParts=root.querySelector('#world-map')?pendingParts:null;pendingParts=null;
    mapStale=false;touchedTokens.clear();
    root.querySelector<HTMLElement>('.app-shell')?.classList.toggle('on-board',screen==='table');
    root.querySelector<HTMLElement>('.app-shell')?.classList.toggle('menu-sheet-open',!!modal&&screen!=='table');
    const homePanel=screen==='setup'?root.querySelector<HTMLElement>('.classic-settings'):null;
    if(homePanel)homePanel.scrollTop=homeScroll;
    decorateIcons(root);
    bindMap();
    fitMapTargets();
    previewMove();
    const panel=root.querySelector<HTMLElement>('[data-floating]');
    if(panel){
      positionPanel(root,panel,[selected,target].filter((n): n is number=>n!==null),panelPosition??undefined);
      bindPanelDrag(panel);
    }
  }
  function openSavedSlot(id:string) {
    cancelPresentation();
    // INIT may already have projected this exact paused revision on the Home.
    // Selecting a slot is navigation, not a clock update. Discard that cached
    // projection so the next authorized STATE always builds the board, even
    // when ID, revision and paused are identical. Never render another slot's
    // cached private information while waiting for STATE or PRIVACY.
    state=null;privacy=null;selected=null;target=null;cardSelection=[];
    turnSummary=null;pendingCommand=false;screen='table';modal=null;
    send({type:'SLOT_SELECT',id});
  }
  function start() {
    cancelPresentation();
    privacy=null;config.participants=participants(config);config.name=config.participants.find(p=>p.human)?.name??config.name;
    persist();
    if(config.seedLabel&&!config.seedLabel.startsWith('RKO2:'))config.seed=seedNumber(config.seedLabel);
    modal = null;
    selected = null;
    target = null;
    objectiveView = false;
    viewport = {
      x: 0,
      y: 0,
      w: 1240,
      h: mapFor(config).height
    };
    speed=config.botSpeed??1;
    screen = 'table';
    send({
      type: 'NEW',
      config
    });
  }
  function inspectTerritory(id:number){if(!state||privacy)return;inspected=id;modal='inspect';render();}
  function onTerritory(id: number) {
    if (!state || presenting || !humanTurn() || pendingCommand) return;
    // The attack and move panels float beside the map: a tap on the map re-aims them
    // instead of being ignored until the panel is closed.
    const floating=modal==='combat'&&state.phase==='ATTACK'||modal==='move'&&state.phase==='FORTIFY';
    if (modal && !floating) return;
    const cell = state.board[id];
    if (['SETUP_PLACEMENT', 'REINFORCEMENT'].includes(state.phase)) {
      if (cell.owner === state.viewer) command({
        type: 'PLACE',
        territory: id,
        count: state.phase==='SETUP_PLACEMENT'?1:Math.min(placementCount,state.reinforcements)
      });else toast('Puoi rinforzare solo i tuoi territori.');
      return;
    }
    if (state.phase === 'TRIS_EXCHANGE') {
      toast('Conferma prima il cambio tris con “Piazza rinforzi”.');
      return;
    }
    if (state.phase === 'ATTACK') {
      if (cell.owner === state.viewer) {
        // Another own territory becomes the new base right away. Tapping the base
        // again closes its attack panel, or releases it when no panel is open.
        if (selected === id && !floating) selected = null;
        else selected = id;
        target = null;
        if (floating) modal = null;
        blitz = false;
        render();
      } else if (selected !== null && canAttack(state!, selected, id)) {
        target = id;
        modal = 'combat';
        blitz = false;
        render();
      } else toast('Attacco non consentito: scegli un’origine valida e confinante.');
    } else if (state.phase === 'FORTIFY') {
      if (cell.owner !== state.viewer) {
        toast('Lo spostamento richiede due tuoi territori adiacenti.');
        return;
      }
      if (selected === id) {
        // Tapping the origin again releases it.
        selected = null;target = null;modal = null;
      } else if (floating) {
        // With a move already open, the tapped territory becomes the new origin
        // (tapping the destination twice turns it into the origin).
        selected = id;target = null;modal = null;
      } else if (selected !== null && moveBounds(state, selected, id).max >= 1) {
        target = id;
        modal = 'move';
        moveCount = 1;
      } else selected = id;
      render();
    }
  }
  function setZoom(factor: number, deferred=false) {
    const nw = Math.max(380, Math.min(1240, viewport.w * factor)),
      nh = nw * mapFor(state??{}).height / 1240;
    viewport.x += (viewport.w - nw) / 2;
    viewport.y += (viewport.h - nh) / 2;
    viewport.w = nw;
    viewport.h = nh;
    if(deferred)scheduleMapUpdate();else updateMap();
  }
  let mapFrame:number|null=null;
  function scheduleMapUpdate(){
    if(!globalThis.requestAnimationFrame){updateMap();return;}
    if(mapFrame===null)mapFrame=requestAnimationFrame(()=>{mapFrame=null;updateMap();});
  }
  function updateMap() {
    viewport.x = Math.max(-100, Math.min(1240 - viewport.w + 100, viewport.x));
    viewport.y = Math.max(-70, Math.min(mapFor(state??{}).height - viewport.h + 70, viewport.y));
    root.querySelector('#world-map')?.setAttribute('viewBox', `${viewport.x} ${viewport.y} ${viewport.w} ${viewport.h}`);
    fitMapTargets();
  }
  function fitMapTargets(){
    const svg=root.querySelector<SVGSVGElement>('.game-table #world-map');
    if(!svg)return;
    if(gestures?.active){delete svg.dataset.hitScale;return;}
    const matrix=svg.getScreenCTM?.();if(!matrix)return;
    const scale=Math.max(.01,Math.hypot(matrix.a,matrix.b));
    const key=scale.toFixed(5);if(svg.dataset.hitScale===key)return;svg.dataset.hitScale=key;
    svg.querySelectorAll<SVGCircleElement>('.territory-hit,.placement-plus-hit').forEach(el=>el.setAttribute('r',String(22/scale)));
    const labels=Array.from(svg.querySelectorAll<SVGTextElement>('.territory-name'));
    const ids:number[]=[];
    // Batch writes, then reads, then visibility writes: no per-label reflow.
    for(const el of labels){
      const id=Number(el.closest('[data-token]')?.getAttribute('data-token'));ids.push(id);
      const name=viewport.w<750?territories[id].name:territories[id].short;
      if(el.textContent!==name)el.textContent=name;
      el.style.fontSize=`${12/scale}px`;el.style.visibility='visible';
    }
    const occupied=Array.from(svg.querySelectorAll<SVGGraphicsElement>('.army-map-icon')).map(el=>el.getBoundingClientRect());
    const bounds=labels.map(el=>el.getBoundingClientRect());
    const hidden=bounds.map(b=>{
      if(occupied.some(r=>b.left<r.right+4&&b.right>r.left-4&&b.top<r.bottom+2&&b.bottom>r.top-2))return true;
      occupied.push(b);return false;
    });
    labels.forEach((el,i)=>{if(hidden[i])el.style.visibility='hidden';});
    mapTargets={hitR:String(22/scale),labelFont:labels[0]?.style.fontSize||`${12/scale}px`,hidden:new Set(ids.filter((_,i)=>hidden[i]))};
    // Only invisible touch targets remain 44 CSS pixels. Artwork and names
    // stay in map coordinates, so zoom scales them with their territories.
  }
  let gestureMap:SVGSVGElement|null=null;
  let gestures:ReturnType<typeof bindMapGestures>|null=null;
  function bindMap() {
    const svg=root.querySelector<SVGSVGElement>('.game-table #world-map');
    if(svg===gestureMap)return;
    gestures?.dispose();gestures=null;gestureMap=svg;
    if(!svg)return;
    gestures=bindMapGestures(svg,{
      pick:(x,y)=>resolveMapPointers(svg,[{x,y}])[0],tap:onTerritory,inspect:inspectTerritory,
      pan:(dx,dy)=>{
        const matrix=svg.getScreenCTM();if(!matrix)return;
        const d=matrix.a*matrix.d-matrix.b*matrix.c;if(Math.abs(d)<1e-8)return;
        viewport.x-=(matrix.d*dx-matrix.c*dy)/d;viewport.y-=(-matrix.b*dx+matrix.a*dy)/d;
        scheduleMapUpdate();
      },zoom:factor=>setZoom(factor,true),end:()=>scheduleMapUpdate()
    });
  }
  function click(e: MouseEvent) {
    const el = (e.target as Element).closest<HTMLElement>('button');
    const editorTarget=(e.target as Element).closest('[data-editor-territory]');if(editingScenario&&editorTarget&&editorTarget.getAttribute?.('data-editor-territory')!=null){editorTerritory=Number(editorTarget.getAttribute('data-editor-territory'));render();return;}
    if (!el || el.hasAttribute('disabled')) return;
    if(privacy&&screen==='table'){if(el.dataset.action==='reveal')send({type:'REVEAL',player:privacy.player,token:privacy.token});return;}
    void sounds.unlock();
    if(presenting && el.dataset.card===undefined && el.dataset.removeCard===undefined && el.dataset.speed===undefined && el.dataset.prefInfo===undefined && !['speed-cycle','game-menu','cards','objective','objective-map','objective-view','objective-widget','log','sound','close','pause','home','blitz','zoom-in','zoom-out','reset-map'].includes(el.dataset.action??''))return;
    if(el.dataset.prefInfo){const key=el.dataset.prefInfo;if(prefInfo.has(key))prefInfo.delete(key);else prefInfo.add(key);render();return;}
    if(el.dataset.blitzStep){blitzStop=Math.max(2,Math.min(130,blitzStop+Number(el.dataset.blitzStep)));render();return;}
    if(el.dataset.placeCount){placementCount=Number(el.dataset.placeCount);render();return;}
    if(el.dataset.replayStep&&state?.replay?.length){replayIndex=Math.max(0,Math.min(state.replay.length-1,replayIndex+Number(el.dataset.replayStep)));const body=root.querySelector('.replay-body'),slider=root.querySelector<HTMLInputElement>('#replay-turn');if(slider)slider.value=String(replayIndex);if(body)body.outerHTML=replayBody(state,replayIndex);else render();return;}
    if (el.dataset.count) {
      config.participants=participants(config);config.players = Number(el.dataset.count);config.participants=participants(config);
      config.difficulties = Array.from({
        length: config.players - 1
      }, (_, i) => config.difficulties[i] ?? (config.difficulties.every(d=>d==='survival')?'survival':'medio'));
      render();
      return;
    }
    if (el.dataset.speed !== undefined) {
      speed = Number(el.dataset.speed);
      send({
        type: 'SPEED',
        speed
      });
      render();
      return;
    }
    if (el.dataset.tris !== undefined) {
      const combo = validTris(state!, state!.viewer, state!.players[state!.viewer].cards ?? [])[Number(el.dataset.tris)];
      command({
        type: 'EXCHANGE',
        cards: combo.cards
      });
      return;
    }
    if (el.dataset.removeCard !== undefined) {
      cardSelection=cardSelection.filter(id=>id!==Number(el.dataset.removeCard));
      render();return;
    }
    if (el.dataset.card !== undefined) {
      const id = Number(el.dataset.card);
      cardSelection = cardSelection.includes(id) ? cardSelection.filter(x => x !== id) : [...cardSelection.slice(-2), id];
      render();
      return;
    }
    if (el.dataset.move) {
      const bounds = moveBounds(state!, selected!, target!);
      moveCount = el.dataset.move === 'Min' ? bounds.min : el.dataset.move === 'Max' ? bounds.max : moveCount + (el.dataset.move === '−1' ? -1 : el.dataset.move === '+5' ? 5 : 1);
      render();
      return;
    }
    if(el.dataset.strategy!==undefined){strategyBot=Number(el.dataset.strategy);modal='strategy';render();return;}
    if(el.dataset.slot){openSavedSlot(el.dataset.slot);return;}
    if(el.dataset.slotEdit){const action=el.dataset.slotEdit;if(action==='delete'&&!confirm('Eliminare questa partita?'))return;const name=action==='rename'?prompt('Nome della partita'):'';if(action==='rename'&&name===null)return;send({type:'SLOT_EDIT',id:el.dataset.slotId,action,name});return;}
    if(el.dataset.globalLevel){config.difficulties.fill(el.dataset.globalLevel as never);config.participants=participants(config).map(p=>p.human?p:{...p,difficulty:el.dataset.globalLevel as never});render();return;}
    if(el.dataset.turnSeconds!==undefined){config.turnSeconds=Number(el.dataset.turnSeconds);config.custom=config.turnSeconds===0;render();return;}
    if(el.dataset.endMode){config.endMode=el.dataset.endMode as 'regular'|'countdown';render();return;}
    if(el.dataset.playerInfo!==undefined){inspectedPlayer=Number(el.dataset.playerInfo);modal='player-info';render();return;}
    if(el.dataset.profile){selectedProfile=el.dataset.profile;send({type:'PROFILE',profileId:selectedProfile});screen='profile';modal=null;render();return;}
    if(el.dataset.scenario||el.dataset.scenarioEdit){const found=[...curatedScenarios({...config,participants:participants(config)}),...scenarios].find(sc=>sc.id===(el.dataset.scenario??el.dataset.scenarioEdit));if(!found)return;editingScenario=structuredClone(found);if(el.dataset.scenarioEdit){editingScenario.id=crypto.randomUUID();editorTerritory=0;modal='editor';render();}else{screen='table';modal=null;send({type:'NEW',config:editingScenario.config,scenario:editingScenario});}return;}
    switch (el.dataset.action) {
      case 'summary-continue':turnSummary=null;modal=null;send({type:'SUMMARY_ACK'});render();break;
      case 'tutorial':tutorialDone=false;screen='table';modal=null;send({type:'TUTORIAL'});break;
      case 'tutorial-next':tutorialDone=false;send({type:'TUTORIAL_NEXT'});break;
      case 'slots':resumeRequested=true;send({type:'SLOTS'});modal='slots';render();break;
      case 'profiles':send({type:'PROFILES'});modal='profiles';render();break;
      case 'profile-add':{const name=root.querySelector<HTMLInputElement>('#new-profile')?.value;if(name?.trim())send({type:'PROFILE_ADD',name});break;}
      case 'scenarios':send({type:'SCENARIOS'});modal='scenarios';render();break;
      case 'editor-new':editingScenario=scenarioFrom({...config,participants:participants(config)});editorTerritory=0;modal='editor';render();break;
      case 'editor-save':case 'editor-play':case 'editor-export':if(editingScenario){try{scenarioGame(editingScenario);if(el.dataset.action==='editor-save'){send({type:'SCENARIO_SAVE',scenario:editingScenario});toast('Scenario salvato');}else if(el.dataset.action==='editor-play'){modal=null;screen='table';send({type:'NEW',config:editingScenario.config,scenario:editingScenario});}else{const url=URL.createObjectURL(new Blob([JSON.stringify(editingScenario)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='risiko-scenario.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}}catch(error){toast(String(error));}}break;
      case 'game-menu':modal='game-menu';render();break;
      case 'map-layer':mapLayer=mapLayer==='standard'?'control':mapLayer==='control'?'objective':'standard';objectiveView=mapLayer==='objective';render();toast(mapLayer==='standard'?'Vista cartografica':mapLayer==='control'?'Controllo giocatori':'Punti obiettivo');break;
      case 'seed-apply':try{if(readMatchCode(config.seedLabel??'')){modal='seed-confirm';render();}else{config.seed=seedNumber(config.seedLabel??'');toast('Seed impostato');}}catch(error){toast(String(error));}break;
      case 'seed-confirm':try{const parsed=readMatchCode(config.seedLabel??'');if(parsed){config={...parsed,seedLabel:String(parsed.seed)};modal=null;render();}}catch(error){toast(String(error));}break;
      case 'seed-copy':case 'seed-share':{if(!config.seedLabel){config.seedLabel=String(crypto.getRandomValues(new Uint32Array(1))[0]);render();}if(!config.seedLabel.startsWith('RKO2:'))config.seed=seedNumber(config.seedLabel);const text=matchCode({...config,participants:participants(config)});if(el.dataset.action==='seed-share'&&navigator.share)void navigator.share({title:'Codice Partita RisiKo',text}).catch(()=>{});else void navigator.clipboard.writeText(text).then(()=>toast('Codice partita copiato')).catch(()=>toast('Copia il seed dal campo di testo'));break;}

      case 'install': modal='install';render();break;
      case 'pwa-install': void installWebApp().then(()=>toast('Su iPhone aggiungi l’app alla Home dal menu Condividi di Safari.')).catch(()=>toast('Usa il menu del browser per installare.'));break;
      case 'pwa-update': updateWebApp();toast('Controllo aggiornamenti: serve una connessione.');break;
      case 'backup': modal='backup';render();break;
      case 'export-backup': send({type:'EXPORT_BACKUP'});toast('Preparazione del backup…');break;
      case 'share-backup': {
        const file=new File([backupText],backupFilename(),{type:'application/json'});
        if(navigator.canShare?.({files:[file]}))void navigator.share({files:[file],title:'Backup RisiKo'}).catch(()=>{});
        else toast('Usa «Scarica file JSON» e conserva il file scaricato.');break;
      }
      case 'merge-import':case 'confirm-import': if(importPreview){send({type:'IMPORT_BACKUP',text:importText,mode:el.dataset.action==='merge-import'?'merge':'replace'});importPreview=null;importText='';modal='backup';render();}break;
      case 'audio': modal='audio';render();break;
      case 'audio-test': void sounds.unlock().then(()=>{sounds.clash();if(!sounds.ready)toast('Tocca ancora Prova il clash per attivare l’audio.');});break;
      case 'policy-all': config.botPolicies=Array.from({length:5},()=>({...config.botPolicies![strategyBot]}));toast('Strategia applicata a tutti i bot');break;
      case 'policy-reset': config.botPolicies![strategyBot]=botPolicy({personality:config.botPolicies![strategyBot].personality});render();break;
      case 'exchange-selected':
        if(state&&exchangeValue(state,state.viewer,cardSelection)>0)command({type:'EXCHANGE',cards:[...cardSelection]});
        break;
      case 'undo-place':command({type:'UNDO_PLACE'});break;
      case 'objective-widget':modal='objective';render();break;
      case 'names': showNames=!showNames;persist();render();break;
      case 'speed-cycle':{
        speed=speed===1?2:speed===2?0:1;config.botSpeed=speed;send({type:'SPEED',speed});persist();
        // While bot moves are playing render() holds the scene: update the bolts in place.
        if(presenting&&typeof document.createElement==='function'&&el.isConnected){
          const holder=document.createElement('div');holder.innerHTML=speedButton(speed);
          if(holder.firstElementChild)patchElement(el,holder.firstElementChild);
        }
        render();break;
      }
      case 'advice':if(state&&humanTurn()){adviceLines=null;modal='advice';send({type:'HINT'});render();}break;
      case 'configure':
        screen='setup';modal=null;render();break;
      case 'survival':
        config.difficulties.fill('survival');config.participants=participants(config).map(p=>p.human?p:{...p,difficulty:'survival'});screen='setup';modal=null;render();break;
      case 'new':start();break;
      case 'confirm-new':
        start();
        break;
      case 'resume':
        screen = 'table';
        modal = null;
        send({
          type: 'RESUME'
        });
        break;
      case 'home':
        cancelPresentation();
        if (state && state.phase !== 'GAME_OVER') send({
          type: 'PAUSE'
        });
        screen = 'home';
        modal = null;
        send({
          type: 'PROFILE',profileId:selectedProfile
        });
        render();
        break;
      case 'profile':
        cancelPresentation();
        if (state && state.phase !== 'GAME_OVER') send({
          type: 'PAUSE'
        });
        screen = 'profile';
        modal = null;
        send({
          type: 'PROFILE',profileId:selectedProfile
        });
        render();
        break;
      case 'blind-all':
        config.difficulties.fill('casuale');config.participants=participants(config).map(p=>p.human?p:{...p,difficulty:'casuale'});
        render();
        break;
      case 'rules':
      case 'cards':
      case 'objective':
        modal = el.dataset.action;
        render();
        break;
      case 'objective-view':
        objectiveView = !objectiveView;
        render();
        break;
      case 'objective-map':
        objectiveView = true;
        modal = null;
        render();
        break;
      case 'close':
        if(modal==='summary'){turnSummary=null;send({type:'SUMMARY_ACK'});}
        else if(turnSummary){modal='summary';render();break;}
        if(consulting() && (state?.phase!=='POST_CONQUEST_MOVE'||!humanTurn())){
          modal=null;blitz=false;
          if(root.querySelector('#dialogs'))refreshDialogs();else render();
          break;
        }
        if (state?.phase !== 'POST_CONQUEST_MOVE' || !humanTurn()) modal = null;
        else if(consulting()) modal = 'move';
        blitz = false;
        render();
        break;
      case 'roll':
        command({
          type: 'ATTACK',
          from: selected!,
          to: target!
        });
        break;
      case 'blitz':
        if(presenting){blitz=false;const stop=root.querySelector<HTMLElement>('.stop-blitz');if(stop)stop.textContent='Blitz fermato';break;}
        blitz = !blitz;
        if(blitz && state!.board[selected!].armies<blitzStop){blitz=false;toast('Soglia di arresto del Blitz raggiunta.');}
        if (blitz) command({
          type: 'ATTACK',
          from: selected!,
          to: target!
        });
        render();
        break;
      case 'confirm-move':
        command({
          type: 'MOVE',
          from: selected!,
          to: target!,
          count: moveCount
        });
        modal = null;
        selected = target;
        target = null;
        break;
      case 'next':
        selected = null;
        target = null;
        command({
          type: 'NEXT'
        });
        break;
      case 'pause':
        blitz = false;
        send({
          type: 'PAUSE'
        });
        break;
      case 'log':
        showLog = !showLog;
        render();
        break;
      case 'sound':
        muted = !muted;sounds.muted=muted;sounds.save();
        render();
        break;
      case 'zoom-in':
        setZoom(.8);
        break;
      case 'zoom-out':
        setZoom(1.25);
        break;
      case 'reset-map':
        viewport = {
          x: 0,
          y: 0,
          w: 1240,
          h: mapFor(state??{}).height
        };
        updateMap();
        break;
    }
  }
  function change(e: Event) {
    if(privacy&&screen==='table')return;
    const el = e.target as HTMLInputElement;
    if(el.id==='profile-category'){profileCategory=el.value;render();return;}
    if(el.id==='replay-turn'){replayIndex=Number(el.value);const body=root.querySelector('.replay-body');if(body&&state)body.outerHTML=replayBody(state,replayIndex);return;}
    if(el.id==='match-seed'){config.seedLabel=el.value;return;}
    if(el.dataset.pref){prefs={...prefs,[el.dataset.pref]:el.checked};persist();render();return;}
    if(el.id==='army-limit'){config.armyLimit=el.checked?undefined:false;persist();render();return;}
    if(el.id==='animation-filter'){animationFilter=el.value;send({type:'ANIMATION_FILTER',filter:animationFilter});persist();return;}
    if(el.id==='global-difficulty'){if(el.value){config.difficulties.fill(el.value as never);config.participants=participants(config).map(p=>({...p,difficulty:el.value as never}));render();}return;}
    if(el.dataset.seatName!==undefined){config.participants=participants(config);config.participants[Number(el.dataset.seatName)].name=el.value;return;}
    if(el.dataset.seatKind!==undefined||el.dataset.seatProfile!==undefined||el.dataset.seatLevel!==undefined){config.participants=participants(config);const i=Number(el.dataset.seatKind??el.dataset.seatProfile??el.dataset.seatLevel),p=config.participants[i];if(el.dataset.seatKind!==undefined)p.human=el.value==='human';if(el.dataset.seatProfile!==undefined){p.profileId=el.value;const profile=localProfiles.find(p=>p.id===el.value);if(profile)p.name=profile.name;}if(el.dataset.seatLevel!==undefined){p.difficulty=el.value as never;if(i>0)config.difficulties[i-1]=el.value as never;}render();return;}
    if(editingScenario){const sc=editingScenario;if(el.id==='scenario-name')sc.name=el.value;if(el.id==='scenario-description')sc.description=el.value;if(el.id==='editor-owner')sc.board[editorTerritory].owner=Number(el.value);if(el.id==='editor-armies')sc.board[editorTerritory].armies=Number(el.value);if(el.id==='editor-round')sc.round=Number(el.value);if(el.id==='editor-active')sc.active=Number(el.value);if(el.id==='editor-territory'){editorTerritory=Number(el.value);render();return;}}
    if(el.id==='scenario-file'){const file=el.files?.[0];if(file&&file.size<1024*1024)void file.text().then(text=>{const sc=JSON.parse(text);scenarioGame(sc);sc.id=crypto.randomUUID();send({type:'SCENARIO_SAVE',scenario:sc});}).catch(error=>toast(String(error)));return;}

    if(el.id==='web-rotation'){try{localStorage.setItem('risiko-web-rotation',el.checked?'on':'off');}catch{}sendWebOrientation(screen==='table'?'landscape':'portrait');return;}
    if(el.id==='backup-file'){
      const file=el.files?.[0];if(!file)return;
      if(file.size>MAX_BACKUP_BYTES){toast('File troppo grande: massimo 64 MB.');return;}
      void file.text().then(raw=>{importPreview=parseBackup(raw);importText=raw;modal='import-confirm';render();}).catch(error=>toast(error instanceof Error?error.message:'File non leggibile.'));
      return;
    }
    if(el.id==='end-mode'){config.endMode=el.value as 'regular'|'countdown';render();return;}
    if(el.id==='countdown-minutes')config.countdownMinutes=Number(el.value);
    if(el.id==='bot-speed'){config.botSpeed=Number(el.value);persist();}
    if(el.id==='bot-personality'){const old=config.botPolicies![strategyBot];config.botPolicies![strategyBot]=botPolicy({personality:el.value as never,graceRounds:old.graceRounds});render();return;}
    if(el.id==='haptics-enabled'){sounds.haptics=el.checked;sounds.save();}
    if(el.id==='blitz-stop'){blitzStop=Number(el.value);const label=root.querySelector('#blitz-limit');if(label)label.textContent=el.value;}
    if(el.id==='antarctica-mode'){config.antarctica=el.checked;render();return;}
    if(el.dataset.policy){const key=el.dataset.policy as typeof policyOptions[number][0];config.botPolicies![strategyBot][key]=el.checked;}
    if(el.id==='grace-rounds')config.botPolicies![strategyBot].graceRounds=Number(el.value);
    if(el.id==='audio-enabled'){muted=!el.checked;sounds.muted=muted;sounds.save();}
    if(el.id==='audio-volume'){sounds.volume=Number(el.value)/100;sounds.save();}
    if (el.id === 'player-name') config.name = el.value;
    if (el.id === 'turn-time'){config.turnSeconds = Number(el.value);config.custom=config.turnSeconds===0;}
    if (el.dataset.bot !== undefined) {
      config.difficulties[Number(el.dataset.bot)] = el.value as never;
      render();
    }
    if (el.id === 'move-range') {
      moveCount = Number(el.value);
      const label = root.querySelector('#move-number');
      if (label) label.textContent = String(moveCount);
      previewMove();
    }
  }
  function visibility() {
    if (document.hidden) {
      gestures?.reset();
      blitz = false;
      send({
        type: 'PAUSE'
      });
    }
  }
  root.addEventListener('click', click);
  root.addEventListener('input', change);
  root.addEventListener('keydown', e => {
    if(privacy&&screen==='table'){if(e.key==='Tab'){e.preventDefault();root.querySelector<HTMLButtonElement>('[data-action="reveal"]')?.focus();}return;}
    if(presenting&&!consulting())return;
    if (e.key === 'Escape' && (state?.phase !== 'POST_CONQUEST_MOVE' || !humanTurn())) {
      if(modal==='summary'){turnSummary=null;send({type:'SUMMARY_ACK'});}
      modal = turnSummary?'summary':null;
      blitz = false;
      render();
    }
    if (e.key === 'Enter') {
      const id = (e.target as Element).closest('[data-territory]')?.getAttribute('data-territory');
      if (id) onTerritory(Number(id));
    }
  });
  document.addEventListener('visibilitychange', visibility);
  const onViewportResize=()=>{
    gestures?.reset();
    fitMapTargets();
    root.querySelectorAll<HTMLElement>('[data-floating]').forEach(panel=>positionPanel(root,panel,[selected,target].filter((n):n is number=>n!==null)));
  };
  globalThis.addEventListener?.('resize',onViewportResize);
  const resetGestures=()=>gestures?.reset();
  globalThis.addEventListener?.('blur',resetGestures);
  const nativePause = () => {
    gestures?.reset();
    blitz = false;
    send({
      type: 'PAUSE'
    });
  };
  document.addEventListener('risiko-pause', nativePause);
  worker.onmessage = ({
    data
  }) => {
    if(data.type==='HINT'){if(modal==='advice'&&state&&data.revision===state.revision){adviceLines=data.lines;render();}return;}
    if(data.type==='TURN_SUMMARY'){const voice:string[]=prefs.narration&&Array.isArray(data.voice)?data.voice:[];if(!data.lines.length&&!voice.length){send({type:'SUMMARY_ACK'});return;}turnSummary=data.lines;turnVoice=voice;if(screen==='table'&&!consulting()&&!state?.paused){modal='summary';render();}return;}
    if(data.type==='TUTORIAL_DONE'){tutorialDone=true;return;}
    if(data.type==='TUTORIAL_FINISHED'){screen='home';state=null;modal=null;send({type:'SLOTS'});render();toast('Tutorial completato');return;}
    if(data.type==='PRIVACY'){cancelPresentation();privacy={player:data.player,name:data.name,color:data.color,token:data.token};state=null;modal=null;selected=null;target=null;cardSelection=[];dialogMarkup='';dialogModal=null;pendingCommand=false;render();return;}
    if(data.type==='SLOTS'){slots=data.slots;if(resumeRequested&&slots.length===1){resumeRequested=false;openSavedSlot(slots[0].id);return;}resumeRequested=false;hasGame=slots.some(s=>s.phase!=='GAME_OVER');render();return;}
    if(data.type==='SLOTS_CHANGED'){send({type:'SLOTS'});return;}
    if(data.type==='PROFILES'){localProfiles=data.profiles;render();return;}
    if(data.type==='SCENARIOS'){scenarios=data.scenarios;render();return;}
    if(data.type==='CLOCK'){
      if(state&&state.id===data.id&&state.revision===data.revision&&!presenting){
        state={...state,remainingMs:data.remainingMs,matchRemainingMs:data.matchRemainingMs,elapsedMs:data.elapsedMs};
        const timer=root.querySelector('#timer'),match=root.querySelector('#match-timer');
        if(timer)timer.textContent=state.phase==='SETUP_PLACEMENT'||!state.turnSeconds?'—':duration(state.remainingMs);
        if(match)match.textContent=duration(state.matchRemainingMs??0);
      }
      return;
    }
    if(data.type==='LOCAL_SAVE'){if(!data.state){clearLocalSnapshot();return;}if(!writeLocalSnapshot(data.state)&&!localSaveWarning){localSaveWarning=true;toast('Copia locale non disponibile; il salvataggio principale resta in IndexedDB.');}return;}
    if(data.type==='BACKUP_FILE'){
      if(backupURL)URL.revokeObjectURL(backupURL);backupText=data.text;
      backupURL=URL.createObjectURL(new Blob([backupText],{type:'application/json'}));modal='backup';render();return;
    }
    if(data.type==='BACKUP_RESTORED'){
      cancelPresentation();state=null;profile=data.profile;config.name=profile.name;screen='home';modal=null;
      hasGame=!!data.state&&data.state.phase!=='GAME_OVER';
      if(data.state)receiveState(data.state);else render();toast('Backup ripristinato. La partita è in pausa.');return;
    }
    if (data.type === 'ERROR') {
      pendingCommand = false;
      blitz = false;
      toast(data.message);
      return;
    }
    if (data.type === 'READY') {
      ready = true;
      hasGame = data.hasGame;
      render();
    }
    if (data.type === 'PROFILE') {
      profile = data.profile;
      if (config.name === 'Comandante') config.name = profile.name;
      render();
    }
    if (data.type === 'TRANSITION') {
      const t=data.transition as Transition;
      if(presenting?.id===t.id)return;
      if(lastPresentedId===t.id){send({type:'PRESENTED',id:t.id});return;}
      cancelPresentation();
      if(screen!=='table'||document.hidden){send({type:'PRESENTED',id:t.id});receiveState(t.after);return;}
      state=t.before;presenting=t;pendingCommand=true;mapStale=true;
      // The viewport belongs to the player. Effects must not zoom out to
      // reveal off-screen territories or restore an older camera after a gesture.
      // The map already shows transition.before. Keep its SVG mounted while
      // effects run, instead of reparsing every path twice per action.
      if(root.querySelector('#world-map')){updateMap();refreshDialogs();}
      else render(true);

      cancelEffects=playTransition(root,t,()=>{
        if(presenting?.id!==t.id)return;
        lastPresentedId=t.id;lastBattleMessage=t.after.lastBattle?.message??'';cancelPresentation();send({type:'PRESENTED',id:t.id});receiveState(t.after);
      },()=>sounds.clash(),cue=>{if(cue==='deploy')sounds.playDeploy();if(cue==='dice')sounds.playDiceRoll();if(cue==='conquest')sounds.playConquest();if(cue==='draw')sounds.playCardDraw();if(cue==='trade')sounds.playCardTrade();});
      return;
    }
    if (data.type === 'STATE') {
      privacy=null;
      if(presenting)cancelPresentation();
      receiveState(data.state);
    }
  };
  function receiveState(nextState: GameView) {
      const previous = state;
      state = nextState;
      cardSelection=cardSelection.filter(id=>state!.players[state!.viewer].cards?.includes(id));
      if(previous?.id===state.id && previous.active!==previous.viewer && state.active===state.viewer && !state.paused)sounds.playTurnStart();
      if(!previous||previous.id!==state.id)viewport={x:0,y:0,w:1240,h:mapFor(state).height};

      hasGame = state!.phase !== 'GAME_OVER';
      const changed = !previous || previous.revision !== state!.revision || previous.paused !== state!.paused || previous.id !== state!.id;
      if (changed) {
        pendingCommand = false;
        if (previous?.active !== state!.active) {
          selected = null;
          target = null;
          if(!consulting())modal = null;
          blitz = false;
        }
        if(modal==='combat' && target!==null && state!.phase==='ATTACK' && state!.board[target].owner===state!.viewer){
          selected=target;target=null;modal=null;blitz=false;
        }
        if (state!.phase === 'GAME_OVER' && screen === 'table') {
          screen = 'results';replayIndex=0;
          modal = null;
          send({
            type: 'PROFILE',profileId:selectedProfile
          });
        }
        if (state!.paused) { if(screen==='table')modal=null; blitz=false; }
        if (screen==='table' && !state!.paused && state!.phase === 'POST_CONQUEST_MOVE' && state!.active === state!.viewer) {
          selected = state!.pending!.from;
          target = state!.pending!.to;
          if(previous?.pending?.from!==state!.pending!.from || previous?.pending?.to!==state!.pending!.to || previous?.phase!=='POST_CONQUEST_MOVE' || previous?.paused)moveCount = moveBounds(state!,selected,target).min;
          if(!consulting())modal = 'move';
          blitz = false;
        }
        if (state!.lastBattle?.message !== lastBattleMessage) {
          lastBattleMessage = state!.lastBattle?.message ?? '';

        }
        render();
        if (blitz && modal === 'combat' && selected !== null && target !== null) {
          if (state!.board[selected].armies>=blitzStop && canAttack(state!, selected, target)) {
            const expected=state!.revision;
            blitzTimer=setTimeout(() => {
            if (blitz && !presenting && state?.revision===expected && modal === 'combat') command({
              type: 'ATTACK',
              from: selected!,
              to: target!
            });
          }, 120); } else {
            blitz = false;
            render();
          }
        }
      } else {
        const timer = root.querySelector('#timer');
        const matchTimer=root.querySelector('#match-timer');if(matchTimer)matchTimer.textContent=duration(state!.matchRemainingMs??0);
        if (timer) timer.textContent = state!.phase === 'SETUP_PLACEMENT' ? '—' : duration(state!.remainingMs);
      }
    }
  worker.onerror = e => toast(`Errore del motore: ${e.message}`);
  const disposeWebApp=initWebApp(()=>{if(screen==='home'||modal==='install')render();});
  render();
  send({
    type: 'INIT', presentation: true, snapshot:readLocalSnapshot()
  });
  send({type:'ANIMATION_FILTER',filter:animationFilter});
  send({type:'PROFILES'});send({type:'SLOTS'});
  root.addEventListener('toggle',e=>{if((e.target as HTMLElement).id==='seed-details')seedOpen=(e.target as HTMLDetailsElement).open;},true);
  // Web fonts can land after the first fit: measure the territory names again.
  const fontsLoaded=()=>{const svg=root.querySelector<SVGSVGElement>('.game-table #world-map');if(svg){delete svg.dataset.hitScale;fitMapTargets();}};
  const fonts=(globalThis.document as Document|undefined)?.fonts;
  fonts?.addEventListener?.('loadingdone',fontsLoaded);
  return () => {
    fonts?.removeEventListener?.('loadingdone',fontsLoaded);
    disposeWebApp();if(backupURL)URL.revokeObjectURL(backupURL);
    globalThis.removeEventListener?.('resize',onViewportResize);
    globalThis.removeEventListener?.('blur',resetGestures);
    gestures?.dispose();gestures=null;gestureMap=null;
    if(mapFrame!==null)cancelAnimationFrame(mapFrame);
    if(dialogExit)clearTimeout(dialogExit);
    cancelPresentation();
    sounds.dispose();
    worker.terminate();
    root.removeEventListener('click', click);
    root.removeEventListener('input', change);
    document.removeEventListener('visibilitychange', visibility);
    document.removeEventListener('risiko-pause', nativePause);
  };
}
