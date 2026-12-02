import { db, type LagkollDB } from './db';
import type { Match, MatchEvent, Player } from '../lib/types';
import { currentSeason } from '../lib/format';

export const newId = () => crypto.randomUUID();

export interface TeamSettings {
  teamName: string;
  season: string;
}

export const DEFAULT_SETTINGS: TeamSettings = { teamName: 'Mitt lag', season: currentSeason() };

export async function getSettings(d: LagkollDB = db): Promise<TeamSettings> {
  const row = await d.settings.get('team');
  return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<TeamSettings>) ?? {}) };
}

export async function saveSettings(s: TeamSettings, d: LagkollDB = db) {
  await d.settings.put({ key: 'team', value: s });
}

export async function savePlayer(p: Player, d: LagkollDB = db) {
  await d.players.put(p);
}

/** Spelare med historik inaktiveras i stället för att raderas, så statistiken finns kvar. */
export async function removePlayer(id: string, d: LagkollDB = db) {
  const used =
    (await d.matches.filter((m) => m.squad.includes(id) || m.goalieId === id).count()) > 0 ||
    (await d.events
      .filter(
        (e) =>
          (e.kind === 'goal' && (e.scorerId === id || e.assistIds.includes(id) || e.onIce.includes(id))) ||
          ((e.kind === 'penalty' || e.kind === 'shot') && e.playerId === id),
      )
      .count()) > 0;
  if (used) await d.players.update(id, { active: false });
  else await d.players.delete(id);
  return used ? 'inaktiverad' : 'raderad';
}

export function blankMatch(season: string, over: Partial<Match> = {}): Match {
  return {
    id: newId(),
    date: new Date().toISOString().slice(0, 10),
    opponent: '',
    home: true,
    type: 'serie',
    season,
    status: 'planerad',
    decision: 'ordinarie',
    squad: [],
    shotsFor: [0, 0, 0, 0],
    shotsAgainst: [0, 0, 0, 0],
    createdAt: Date.now(),
    ...over,
  };
}

export async function saveMatch(m: Match, d: LagkollDB = db) {
  await d.matches.put(m);
}

export async function deleteMatch(id: string, d: LagkollDB = db) {
  await d.transaction('rw', d.matches, d.events, async () => {
    await d.events.where('matchId').equals(id).delete();
    await d.matches.delete(id);
  });
}

export async function saveEvent(e: MatchEvent, d: LagkollDB = db) {
  await d.events.put(e);
}

export async function deleteEvent(id: string, d: LagkollDB = db) {
  await d.events.delete(id);
}

/* ---------------- Säkerhetskopia ---------------- */

export interface Backup {
  app: 'lagkoll';
  version: 1;
  exportedAt: string;
  settings: TeamSettings;
  players: Player[];
  matches: Match[];
  events: MatchEvent[];
}

export async function exportBackup(d: LagkollDB = db): Promise<Backup> {
  return {
    app: 'lagkoll',
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: await getSettings(d),
    players: await d.players.toArray(),
    matches: await d.matches.toArray(),
    events: await d.events.toArray(),
  };
}

/** Ersätter all data med säkerhetskopians innehåll. */
export async function importBackup(raw: unknown, d: LagkollDB = db) {
  const b = raw as Partial<Backup>;
  if (!b || b.app !== 'lagkoll' || !Array.isArray(b.players) || !Array.isArray(b.matches) || !Array.isArray(b.events)) {
    throw new Error('Filen är inte en säkerhetskopia från Lagkoll.');
  }
  await d.transaction('rw', [d.players, d.matches, d.events, d.settings], async () => {
    await Promise.all([d.players.clear(), d.matches.clear(), d.events.clear()]);
    await d.players.bulkPut(b.players!);
    await d.matches.bulkPut(b.matches!);
    await d.events.bulkPut(b.events!);
    if (b.settings) await saveSettings(b.settings, d);
  });
}
