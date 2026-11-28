import type {BotPolicy, GameConfig, Participant} from '../engine/types.ts';

/**
 * Remembered choices: match preparation and in-game preferences survive restarts and new games.
 * Only plain, validated values are restored; anything unexpected falls back to the defaults.
 */
export type Preferences = {
  /** Short comments on what the bots did, shown in the turn summary. On by default. */
  narration: boolean;
  /** Advisor button with the moves a Medium bot would make. Off by default. */
  advisor: boolean;
  /** Ownership of every continent in the objective card. Off by default. */
  continents: boolean;
  /** Borders at risk listed while placing reinforcements. Off by default. */
  borders: boolean;
  animationFilter: 'all' | 'involved' | 'summary';
  showNames: boolean;
};
export const defaultPreferences: Preferences = {narration: true, advisor: false, continents: false, borders: false, animationFilter: 'all', showNames: true};

const KEY = 'risiko-settings';
const configKeys = ['antarctica', 'armyLimit', 'endMode', 'countdownMinutes', 'botSpeed', 'players', 'difficulties', 'turnSeconds', 'botPolicies', 'participants'] as const;
type Saved = {version: 1; config: Partial<GameConfig>; preferences: Partial<Preferences>};

const bool = (v: unknown) => typeof v === 'boolean';
const levels = ['facile', 'medio', 'difficile', 'survival', 'casuale'];

function cleanConfig(raw: Record<string, unknown>): Partial<GameConfig> {
  const c: Partial<GameConfig> = {};
  if (bool(raw.antarctica)) c.antarctica = raw.antarctica as boolean;
  if (bool(raw.armyLimit)) c.armyLimit = raw.armyLimit as boolean;
  if (raw.endMode === 'regular' || raw.endMode === 'countdown') c.endMode = raw.endMode;
  if ([30, 45, 60].includes(raw.countdownMinutes as number)) c.countdownMinutes = raw.countdownMinutes as number;
  if ([0, 1, 2].includes(raw.botSpeed as number)) c.botSpeed = raw.botSpeed as number;
  if ([60, 180, 300, 0].includes(raw.turnSeconds as number)) c.turnSeconds = raw.turnSeconds as number;
  const players = raw.players as number;
  if (![3, 4, 5].includes(players)) return c;
  c.players = players;
  const d = raw.difficulties;
  if (Array.isArray(d) && d.length === players - 1 && d.every(x => levels.includes(x))) c.difficulties = d as GameConfig['difficulties'];
  const p = raw.participants;
  if (Array.isArray(p) && p.length === players && p.every(x => x && bool(x.human) && typeof x.name === 'string' && x.name.length <= 40 && (x.difficulty === undefined || levels.includes(x.difficulty)) && (x.profileId === undefined || typeof x.profileId === 'string'))) c.participants = (p as Participant[]).map(x => ({...x}));
  const b = raw.botPolicies;
  if (Array.isArray(b) && b.length >= 4 && b.every(x => x && typeof x === 'object')) c.botPolicies = b as BotPolicy[];
  return c;
}

export function loadSettings(): {config: Partial<GameConfig>; preferences: Preferences} {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null;
    if (!raw || raw.version !== 1) return {config: {}, preferences: {...defaultPreferences}};
    const p = raw.preferences ?? {}, preferences = {...defaultPreferences};
    for (const key of ['narration', 'advisor', 'continents', 'borders', 'showNames'] as const) if (bool(p[key])) preferences[key] = p[key] as boolean;
    if (['all', 'involved', 'summary'].includes(p.animationFilter as string)) preferences.animationFilter = p.animationFilter as Preferences['animationFilter'];
    return {config: cleanConfig((raw.config ?? {}) as Record<string, unknown>), preferences};
  } catch { return {config: {}, preferences: {...defaultPreferences}}; }
}

let last = '';
export function saveSettings(config: GameConfig, preferences: Preferences) {
  const picked = Object.fromEntries(configKeys.filter(key => config[key] !== undefined).map(key => [key, config[key]]));
  const text = JSON.stringify({version: 1, config: picked, preferences} satisfies Saved);
  if (text === last) return;
  try { localStorage.setItem(KEY, text); last = text; } catch { /* Private mode or full storage: settings stay for this session. */ }
}
