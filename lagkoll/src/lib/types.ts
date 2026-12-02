/** Period 1–3 är ordinarie tid, 4 är förlängning. */
export type Period = 1 | 2 | 3 | 4;
export const PERIODS: Period[] = [1, 2, 3, 4];

export type MatchType = 'serie' | 'cup' | 'traning';
export type Position = 'F' | 'C' | 'B' | 'MV';
export type Team = 'us' | 'them';

/**
 * Spelstyrka sett från det målgörande lagets håll.
 * EQ = lika många, PP = powerplay, SH = boxplay (mål i numerärt underläge),
 * EN = tom bur, PS = straffslag under matchtid.
 */
export type Strength = 'EQ' | 'PP' | 'SH' | 'EN' | 'PS';

export type PenaltyCode = '2' | '2+2' | '5' | '10' | 'MS';

/** Hur matchen avgjordes. Vid straffar läggs ett avgörande mål till vinnaren. */
export type Decision = 'ordinarie' | 'forlangning' | 'straffar';

export interface Player {
  id: string;
  name: string;
  number?: number;
  position: Position;
  active: boolean;
  createdAt: number;
}

export interface Match {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM */
  time?: string;
  opponent: string;
  home: boolean;
  type: MatchType;
  /** t.ex. "2026/27" */
  season: string;
  venue?: string;
  status: 'planerad' | 'rapporterad';
  decision: Decision;
  /** Bara när decision = 'straffar'. */
  shootoutWinner?: Team;
  /** Spelare som var uttagna till matchen. */
  squad: string[];
  /** Målvakten som stod matchen. */
  goalieId?: string;
  /** Skott på mål per period (index 0–3), inklusive mål. */
  shotsFor: number[];
  shotsAgainst: number[];
  faceoffsWon?: number;
  faceoffsLost?: number;
  notes?: string;
  createdAt: number;
}

interface EventBase {
  id: string;
  matchId: string;
  period: Period;
  /** Sekunder in i perioden. */
  clock: number;
  createdAt: number;
}

export interface GoalEvent extends EventBase {
  kind: 'goal';
  team: Team;
  strength: Strength;
  /** Bara för egna mål. */
  scorerId?: string;
  assistIds: string[];
  /** Egna spelare på plan (för +/−). Tomt = okänt. */
  onIce: string[];
}

export interface PenaltyEvent extends EventBase {
  kind: 'penalty';
  team: Team;
  code: PenaltyCode;
  /** Bara för egna utvisningar. */
  playerId?: string;
  reason?: string;
}

export type ShotResult = 'raddad' | 'utanfor' | 'blockerad';

/** Skott som inte blev mål. Mål registreras som GoalEvent. */
export interface ShotEvent extends EventBase {
  kind: 'shot';
  team: Team;
  result: ShotResult;
  playerId?: string;
}

export type MatchEvent = GoalEvent | PenaltyEvent | ShotEvent;
