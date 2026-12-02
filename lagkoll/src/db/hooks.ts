import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { db } from './db';
import { DEFAULT_SETTINGS, getSettings, type TeamSettings } from './repo';
import type { Match, MatchEvent, Player } from '../lib/types';

export interface AllData {
  loaded: boolean;
  settings: TeamSettings;
  players: Player[];
  playersById: Map<string, Player>;
  matches: Match[];
  events: MatchEvent[];
}

/** Ett lag har några hundra händelser per säsong – allt hålls i minnet och räknas live. */
export function useData(): AllData {
  const settings = useLiveQuery(() => getSettings(), []);
  const players = useLiveQuery(() => db.players.toArray(), []);
  const matches = useLiveQuery(() => db.matches.toArray(), []);
  const events = useLiveQuery(() => db.events.toArray(), []);
  return useMemo(() => {
    const ps = (players ?? []).sort((a, b) => (a.number ?? 999) - (b.number ?? 999) || a.name.localeCompare(b.name, 'sv'));
    return {
      loaded: !!settings && !!players && !!matches && !!events,
      settings: settings ?? DEFAULT_SETTINGS,
      players: ps,
      playersById: new Map(ps.map((p) => [p.id, p])),
      matches: matches ?? [],
      events: events ?? [],
    };
  }, [settings, players, matches, events]);
}
