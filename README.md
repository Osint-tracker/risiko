<p align="center">
  <img src="docs/readme-assets/banner.svg" alt="RisiKo Offline — strategia a turni contro i bot, sul telefono e senza rete" width="100%">
</p>

<p align="center">
  <a href="https://github.com/Osint-tracker/risiko/actions/workflows/android.yml"><img alt="Build e verifica Android" src="https://github.com/Osint-tracker/risiko/actions/workflows/android.yml/badge.svg"></a>
  <img alt="TypeScript 5.9" src="https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white">
  <img alt="Vite 7" src="https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white">
  <img alt="Capacitor 8" src="https://img.shields.io/badge/Capacitor-8-119EFF?logo=capacitor&logoColor=white">
  <img alt="Android 7.0+" src="https://img.shields.io/badge/Android-7.0%2B-3DDC84?logo=android&logoColor=white">
  <img alt="PWA offline" src="https://img.shields.io/badge/PWA-offline-5A0FC8?logo=pwa&logoColor=white">
  <img alt="Versione 2.0.0" src="https://img.shields.io/badge/versione-2.0.0-c8a45a">
  <img alt="Licenza non specificata" src="https://img.shields.io/badge/licenza-non%20specificata-lightgrey">
  <img alt="Progetto personale" src="https://img.shields.io/badge/stato-progetto%20personale-0b1f2e">
</p>

**RisiKo Offline** è un gioco di strategia a turni per un giocatore contro 2–4 bot, oppure per più persone sullo stesso telefono. Tutto gira sul dispositivo: niente account, niente server, niente rete. Il motore delle regole e l'intelligenza artificiale vivono in un Web Worker; l'interfaccia disegna la plancia in SVG ed è pensata per lo smartphone in orizzontale.

> Progetto amatoriale, non ufficiale e senza scopo commerciale. Non è affiliato ai titolari del marchio RisiKo!, che appartiene ai rispettivi proprietari. Geometrie, icone e grafica sono ricostruzioni locali.

## Indice

- [In breve](#in-breve)
- [Regole supportate](#regole-supportate)
- [Caratteristiche](#caratteristiche)
- [L'intelligenza artificiale](#lintelligenza-artificiale)
- [Screenshots](#screenshots)
- [Architettura](#architettura)
- [Sviluppo locale](#sviluppo-locale)
- [Build dell'APK](#build-dellapk)
- [Documentazione](#documentazione)

## In breve

| Aspetto | In questa versione |
| --- | --- |
| **Giocatori** | 3–5 partecipanti: un umano e 2–4 bot, oppure più umani in Pass & Play con schermata di passaggio |
| **Modalità** | Torneo con obiettivi a punti; fine partita con *sdadata* dal giro 20 oppure **Countdown** da 30, 45 o 60 minuti |
| **Plancia** | 42 territori e 6 continenti; variante facoltativa con **Antartide** (2 territori, bonus +2) |
| **Bot** | 4 livelli più *Casuale* (livello nascosto fino alla fine), 4 personalità e 8 priorità configurabili |
| **Piattaforme** | APK Android (Capacitor), PWA installabile e progetto iOS nativo |
| **Salvataggi** | Automatici dopo ogni azione (IndexedDB + copia locale), archivio partite, backup in JSON |

## Regole supportate

Le regole seguono la trascrizione del regolamento di riferimento e le integrazioni descritte in [`docs/REGOLE.md`](docs/REGOLE.md). Il motore rifiuta ogni comando illegale: non serve un arbitro.

**Preparazione**

- 35, 30 o 25 armate iniziali per 3, 4 o 5 giocatori, piazzate a gruppi di tre.
- Territori e obiettivi distribuiti a caso; nessuno inizia con più di metà di un continente.

**Turno**

- Rinforzi pari a `floor(territori / 3)` più i bonus dei continenti: Nord America +5, Sud America +2, Europa +5, Africa +3, Asia +7, Oceania +2 (Antartide +2).
- Al massimo 130 carri per giocatore; il limite si può togliere in preparazione.
- Attacco con fino a tre dadi per parte; il difensore vince i pareggi. Dopo una conquista si spostano almeno tanti carri quanti erano i dadi dell'ultimo attacco.
- Nei giri 1–4 non si può attaccare l'ultimo territorio di un avversario.
- Uno spostamento strategico finale tra territori propri confinanti.
- Timer per turno da 1, 3 o 5 minuti, oppure senza limite. Allo scadere il motore completa il turno: rinforzi sui territori meno presidiati e solo lo spostamento obbligatorio.

**Carte**

- Mazzo di 42 carte territorio (14 per simbolo) più 2 Jolly; con l'Antartide 2 carte in più.
- Una carta a fine turno se hai conquistato almeno un territorio; al massimo 7 in mano.
- Tris: tre uguali 8 armate, tre diversi 10, Jolly più due uguali 12, +2 per ogni territorio della combinazione che possiedi.
- Eliminando un avversario ne prendi le carte fino al limite di 7.

**Fine partita**

- **RisiKo!**: completare il proprio obiettivo vale la vittoria immediata e 100 punti.
- 16 obiettivi Torneo da 86 punti ciascuno; classifica per punti in obiettivo, poi punti fuori obiettivo, poi ordine di gioco inverso.
- **Sdadata** dalla fine del giro 20: due dadi, la partita si chiude con un risultato pari o inferiore alla soglia (da 4 a 7); niente lancio con tre o più conquiste nel turno.
- **Countdown**: la partita termina allo scadere del tempo scelto.

## Caratteristiche

**Partita**

- Attacco singolo o **Blitz** con soglia di arresto, probabilità di conquista mostrata prima di attaccare.
- Annullamento dell'ultimo piazzamento durante i rinforzi.
- Vista dei punti obiettivo sulla plancia e carta obiettivo sempre consultabile.
- Riepilogo del turno dei bot: conquiste, eliminazioni, bonus continentali presi o persi, territori che hai perso, con un breve commento su cosa hanno fatto i bot (disattivabile).
- Velocità dei bot **Normale**, **Veloce** o **Istantaneo** dal pulsante con le saette sulla plancia.
- Aiuti facoltativi, spenti di default, nel menu partita: consigliere con le mosse di un bot Medio, quadro dei continenti nella carta obiettivo, confini a rischio durante i rinforzi. Ogni voce ha una (i) con la spiegazione.
- Pausa automatica quando l'app va in background. Se vieni eliminato, i bot proseguono fino alla fine e puoi accelerarli.

**Preparazione e contenuti**

- Codice partita condivisibile (seme, giocatori e impostazioni) per rigiocare la stessa partita.
- Scenari pronti ed **editor di scenari** con salvataggio ed esportazione.
- Tutorial guidato.
- Velocità iniziale dei bot e filtro delle animazioni.
- Le impostazioni scelte (giocatori, livelli, modalità, Antartide, limite di 130 carri, velocità, aiuti) restano per le partite successive.

**Dopo la partita**

- Risultati con obiettivi svelati, livelli dei bot rivelati, andamento dei punti per giro, **replay** turno per turno e resoconto strategico.
- Profili locali con esperienza e livello; statistiche divise tra Torneo contro bot, Pass & Play e partite personalizzate, con istogramma dei dadi.

**Interfaccia e dispositivo**

- Plancia SVG con zoom (pinch, rotella, pulsanti), trascinamento e pressione prolungata per ispezionare un territorio.
- Bersagli di tocco da 44 px a qualunque zoom; nomi dei territori nascosti quando si sovrappongono.
- Audio e vibrazione, orientamento gestito per schermata, schermo intero su Android.
- Archivio partite (rinomina, duplica, elimina) e backup JSON con unione o sostituzione.

## L'intelligenza artificiale

I bot giocano con le stesse informazioni di un giocatore umano: non vedono obiettivi né carte altrui. Deducono gli obiettivi degli avversari dalle mosse visibili e stimano le loro mani dal numero di carte.

### Livelli

| Livello | Come decide | Tempo per decisione |
| --- | --- | --- |
| **Facile** | Euristica a un passo, più prudente, con scatti d'istinto più frequenti; personalità applicata al 55% | 15 ms |
| **Medio** | Pianificatore tattico con una breve prosecuzione dell'attacco, pesata sulle probabilità | 40 ms |
| **Difficile** | Simulazioni Monte Carlo: 4 attacchi candidati, 24 campioni con risposte degli avversari a profondità 5 | 80 ms |
| **Survival** | Come Difficile ma più a fondo: 6 candidati, 48 campioni a profondità 8, nessuna imprecisione «umana» | 140 ms |
| **Casuale** | Facile, Medio o Difficile estratto a sorte e svelato solo nei risultati | — |

A ogni livello i bot riconoscono chi sta scappando in testa. Quando succede, smettono di logorarsi a vicenda e lo contengono, rompendogli i continenti. Contro un territorio decisivo troppo difeso accumulano carri su un solo fronte invece di sparpagliarli. Il Facile reagisce al leader con metà dell'intensità.

### Personalità

| Personalità | Stile | Priorità disattivate in partenza |
| --- | --- | --- |
| **Equilibrato** | Riferimento neutro: obiettivo, continenti e difesa in equilibrio | nessuna |
| **Stratega** | Punta sul proprio obiettivo, presidia di più, conquista per la carta solo se utile | confini deboli, interrompi bonus, ostacola il consolidamento, contieni il leader |
| **Incursore** | Rompe i continenti altrui, cerca eliminazioni e contrasta il leader, rischia di più | conserva una riserva |
| **Conquistatore** | Costruisce continenti e concentra le armate | confini deboli, ostacola il consolidamento, contieni il leader |

Le otto priorità si possono attivare o disattivare per ogni bot: *Sfrutta i confini deboli*, *Completa continenti*, *Difendi confini e passaggi*, *Ostacola il consolidamento*, *Interrompi i bonus avversari*, *Contieni il leader*, *Cerca eliminazioni vantaggiose*, *Conserva una riserva*. A queste si aggiungono i giri di tregua iniziali.

## Screenshots

<!--
  Sostituisci i segnaposto con le catture del telefono salvate in docs/readme-assets/
  (PNG o WebP, larghezza consigliata 1200 px per le schermate orizzontali, 600 px per la home).
-->

<table>
  <tr>
    <td align="center" width="25%">
      <!-- <img src="docs/readme-assets/home.png" alt="Home" width="100%"> -->
      <sub><b>Home</b><br>Nuova partita, Continua, Statistiche</sub>
    </td>
    <td align="center" width="25%">
      <!-- <img src="docs/readme-assets/plancia-attacco.png" alt="Plancia durante un attacco" width="100%"> -->
      <sub><b>Plancia</b><br>Attacco con probabilità e Blitz</sub>
    </td>
    <td align="center" width="25%">
      <!-- <img src="docs/readme-assets/carte-tris.png" alt="Carte e tris" width="100%"> -->
      <sub><b>Carte</b><br>Scelta del tris e armate bonus</sub>
    </td>
    <td align="center" width="25%">
      <!-- <img src="docs/readme-assets/risultati.png" alt="Risultati e replay" width="100%"> -->
      <sub><b>Risultati</b><br>Classifica, andamento e replay</sub>
    </td>
  </tr>
</table>

## Architettura

```mermaid
flowchart LR
  subgraph UI["Interfaccia · thread principale"]
    APP["App.ts<br/>schermate, eventi, render"] --> VIEWS["views/*<br/>Home, Setup, Board, Carte, Risultati"]
    VIEWS --> MAP["BoardMap.ts<br/>plancia SVG"]
    APP --> GEST["mapGestures.ts<br/>pan, zoom, tocchi"]
    APP --> FX["effects.ts + AudioService<br/>animazioni e suoni"]
  end
  subgraph WK["Web Worker · server.worker.ts"]
    ENG["RisikoRulesEngine.ts<br/>regole, comandi, viste pubbliche"]
    AI["ai/*<br/>HumanBot, Strategy, Tactics, Threat"]
    DB[("StorageService<br/>IndexedDB")]
    AI --> ENG --> DB
  end
  APP -- "COMMAND · PAUSE · SPEED" --> WK
  WK -- "STATE · TRANSITION · CLOCK" --> APP
  subgraph BUILD["Build"]
    VITE["Vite 7 → dist/"] --> CAP["Capacitor 8 → APK Android"]
    VITE --> PWA["pwa.html + service worker → PWA"]
  end
```

| Cartella | Contenuto |
| --- | --- |
| `src/engine` | Macchina a stati deterministica, dadi, timer, sdadata, replay e Worker autorevole |
| `src/ai` | Livelli, personalità, tattiche, minaccia del leader, probabilità di conquista |
| `src/data` | Territori, confini, continenti, obiettivi, mazzo e geometria della mappa |
| `src/gui` | Interfaccia in TypeScript senza framework: template a stringhe, aggiornamento del DOM, gesti e animazioni |
| `src/services` | IndexedDB, backup, codici partita, scenari, statistiche |
| `src/pwa` | Avvio e aggiornamento della versione PWA |
| `android`, `ios` | Progetti nativi Capacitor |
| `tests`, `scripts` | Test `node:test`, prove nel browser con Playwright, benchmark dell'IA |

Note: l'ingresso `index.html` carica `src/main.ts`, che monta l'interfaccia senza framework. Ogni comando porta un ID univoco e la revisione dello stato, così non può essere applicato due volte.

## Sviluppo locale

Requisiti: **Node.js 22.18+** (la CI usa Node 24).

```bash
npm install
npm run dev          # build e server locale su http://localhost:4173
npm run typecheck    # controllo TypeScript
npm test             # motore, IA e interfaccia con node:test
npx playwright install chromium
npm run test:ui      # scenari completi nel browser
```

Il gioco va aperto dal server locale, non da `index.html` sul filesystem: Web Worker e IndexedDB richiedono un'origine valida. Senza `npm install`, `npm run build` crea comunque `dist/` togliendo le annotazioni TypeScript con Node.

Benchmark dell'IA: `npm run benchmark:ai`, `benchmark:planner`, `benchmark:arena`, `benchmark:progression`.

## Build dell'APK

Requisiti: Node 22.18+, **JDK 21**, Android SDK con piattaforma e Build Tools **36** (`ANDROID_HOME` impostato).

```bash
npm install
npm run apk          # build web, cap sync android, gradlew assembleDebug
```

L'APK si trova in `android/app/build/outputs/apk/debug/app-debug.apk`. In alternativa `scripts/prepare-android.sh` installa i componenti SDK necessari e copia APK e checksum in `artifacts/`. Il launcher `android/gradlew` scarica Gradle 8.14.3 e ne verifica il checksum.

**Con GitHub Actions** il workflow [*Build e verifica Android*](.github/workflows/android.yml) parte a ogni push su `main` o a mano. Esegue typecheck, test, build web e prove nel browser, poi compila l'APK e lo pubblica come artifact **risiko-offline-debug**. In caso di errore i log completi sono nell'artifact **log-compilazione**.

Compatibilità: Android 7.0+ (minSdk 24, target 36), con Android System WebView aggiornato.

## Documentazione

- [`docs/REGOLE.md`](docs/REGOLE.md): regole adottate e integrazioni.
- [`docs/FONTI.md`](docs/FONTI.md): provenienza dei dati e limiti di fedeltà.
- [`docs/PWA-IPHONE.md`](docs/PWA-IPHONE.md): versione PWA su iPhone.
- [`docs/IPHONE.md`](docs/IPHONE.md): build nativa iOS con Xcode.
