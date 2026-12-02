import Dexie, { type Table } from 'dexie';
import type { Match, MatchEvent, Player } from '../lib/types';

export interface Setting {
  key: string;
  value: unknown;
}

export class LagkollDB extends Dexie {
  players!: Table<Player, string>;
  matches!: Table<Match, string>;
  events!: Table<MatchEvent, string>;
  settings!: Table<Setting, string>;

  constructor(name = 'lagkoll') {
    super(name);
    this.version(1).stores({
      players: 'id, name, number, active',
      matches: 'id, date, season, type, status',
      events: 'id, matchId, kind',
      settings: 'key',
    });
  }
}

export const db = new LagkollDB();
