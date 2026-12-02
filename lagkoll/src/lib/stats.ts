import type {
  GoalEvent,
  Match,
  MatchEvent,
  MatchType,
  PenaltyCode,
  PenaltyEvent,
  Player,
  ShotEvent,
  Strength,
  Team,
} from './types';

/* ------------------------------------------------------------------ */
/* Grundregler                                                         */
/* ------------------------------------------------------------------ */

/** Utvisningsminuter per kod. Matchstraff räknas som 20 min i statistiken. */
export const PENALTY_MINUTES: Record<PenaltyCode, number> = {
  '2': 2,
  '2+2': 4,
  '5': 5,
  '10': 10,
  MS: 20,
};

/** Koder som ger motståndaren numerärt överläge (10 min är personligt straff). */
export const POWERPLAY_CODES: PenaltyCode[] = ['2', '2+2', '5', 'MS'];

/** +/− räknas på mål i lika styrka, boxplay och tom bur – inte powerplay eller straffslag. */
export function countsForPlusMinus(s: Strength): boolean {
  return s === 'EQ' || s === 'SH' || s === 'EN';
}

export function sortEvents<T extends MatchEvent>(events: T[]): T[] {
  return [...events].sort((a, b) => a.period - b.period || a.clock - b.clock || a.createdAt - b.createdAt);
}

const isGoal = (e: MatchEvent): e is GoalEvent => e.kind === 'goal';
const isPenalty = (e: MatchEvent): e is PenaltyEvent => e.kind === 'penalty';
const isShot = (e: MatchEvent): e is ShotEvent => e.kind === 'shot';

/* ------------------------------------------------------------------ */
/* Resultat                                                            */
/* ------------------------------------------------------------------ */

export type Outcome = 'V' | 'O' | 'F';

export interface MatchResult {
  goalsFor: number;
  goalsAgainst: number;
  outcome: Outcome;
  /** Vunnen/förlorad i förlängning eller på straffar. */
  extra: boolean;
  points: number;
}

/** Mål räknas från händelserna. Vid straffavgörande får vinnaren +1 i resultatet. */
export function matchResult(match: Match, events: MatchEvent[]): MatchResult {
  let goalsFor = 0;
  let goalsAgainst = 0;
  for (const e of events) {
    if (e.matchId !== match.id || !isGoal(e)) continue;
    if (e.team === 'us') goalsFor++;
    else goalsAgainst++;
  }
  if (match.decision === 'straffar' && match.shootoutWinner && goalsFor === goalsAgainst) {
    if (match.shootoutWinner === 'us') goalsFor++;
    else goalsAgainst++;
  }
  const outcome: Outcome = goalsFor > goalsAgainst ? 'V' : goalsFor < goalsAgainst ? 'F' : 'O';
  const extra = match.decision !== 'ordinarie' && outcome !== 'O';
  let points = 0;
  if (outcome === 'V') points = extra ? 2 : 3;
  else if (outcome === 'O') points = 1;
  else points = extra ? 1 : 0;
  return { goalsFor, goalsAgainst, outcome, extra, points };
}

/** Lagets skott på mål. Periodräkningen används, men aldrig lägre än antalet mål. */
export function teamShotsOnGoal(match: Match, events: MatchEvent[], team: Team): number {
  const tally = (team === 'us' ? match.shotsFor : match.shotsAgainst).reduce((a, b) => a + (b || 0), 0);
  const fromEvents = events.filter(
    (e) => e.matchId === match.id && e.team === team && (isGoal(e) || (isShot(e) && e.result === 'raddad')),
  ).length;
  const goals = events.filter((e) => e.matchId === match.id && isGoal(e) && e.team === team).length;
  return Math.max(tally, fromEvents, goals);
}

/* ------------------------------------------------------------------ */
/* Filter                                                              */
/* ------------------------------------------------------------------ */

export interface StatsFilter {
  season?: string;
  types?: MatchType[];
  /** Bara de N senaste rapporterade matcherna. */
  lastN?: number;
}

/** Rapporterade matcher som matchar filtret, äldst först. */
export function filterMatches(matches: Match[], f: StatsFilter = {}): Match[] {
  let list = matches
    .filter((m) => m.status === 'rapporterad')
    .filter((m) => !f.season || m.season === f.season)
    .filter((m) => !f.types || f.types.length === 0 || f.types.includes(m.type))
    .sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')) || a.createdAt - b.createdAt);
  if (f.lastN && f.lastN > 0) list = list.slice(-f.lastN);
  return list;
}

function groupEvents(events: MatchEvent[]): Map<string, MatchEvent[]> {
  const map = new Map<string, MatchEvent[]>();
  for (const e of events) {
    const arr = map.get(e.matchId);
    if (arr) arr.push(e);
    else map.set(e.matchId, [e]);
  }
  return map;
}

/* ------------------------------------------------------------------ */
/* Spelarstatistik                                                     */
/* ------------------------------------------------------------------ */

export interface PlayerLine {
  playerId: string;
  gp: number;
  goals: number;
  assists: number;
  points: number;
  pim: number;
  /** null när ingen match har registrerat spelare på plan. */
  plusMinus: number | null;
  shotsOnGoal: number;
  shotAttempts: number;
  /** Andel skott på mål som blev mål, 0–1. null utan skott. */
  shootingPct: number | null;
  ppGoals: number;
  shGoals: number;
  gwGoals: number;
  firstGoals: number;
  pointsPerGame: number;
}

function emptyLine(playerId: string): PlayerLine {
  return {
    playerId,
    gp: 0,
    goals: 0,
    assists: 0,
    points: 0,
    pim: 0,
    plusMinus: null,
    shotsOnGoal: 0,
    shotAttempts: 0,
    shootingPct: null,
    ppGoals: 0,
    shGoals: 0,
    gwGoals: 0,
    firstGoals: 0,
    pointsPerGame: 0,
  };
}

/** Det matchavgörande målet: vårt mål nummer (motståndarens mål + 1) i en vunnen match. */
export function gameWinningGoal(match: Match, events: MatchEvent[]): GoalEvent | undefined {
  const res = matchResult(match, events);
  if (res.outcome !== 'V') return undefined;
  const ours = sortEvents(events.filter((e): e is GoalEvent => isGoal(e) && e.team === 'us' && e.matchId === match.id));
  const theirs = events.filter((e) => isGoal(e) && e.team === 'them' && e.matchId === match.id).length;
  // Vid straffavgörande är det avgörande "målet" straffen, inget mål under matchtid.
  if (match.decision === 'straffar') return undefined;
  return ours[theirs];
}

export function playerStats(players: Player[], matches: Match[], events: MatchEvent[], f: StatsFilter = {}): PlayerLine[] {
  const selected = filterMatches(matches, f);
  const byMatch = groupEvents(events);
  const lines = new Map<string, PlayerLine>(players.map((p) => [p.id, emptyLine(p.id)]));
  const line = (id: string) => {
    let l = lines.get(id);
    if (!l) {
      l = emptyLine(id);
      lines.set(id, l);
    }
    return l;
  };

  for (const m of selected) {
    const evs = byMatch.get(m.id) ?? [];
    for (const id of m.squad) line(id).gp++;

    const gwg = gameWinningGoal(m, evs);
    const first = sortEvents(evs.filter(isGoal))[0];

    for (const e of evs) {
      if (isGoal(e)) {
        if (e.team === 'us') {
          if (e.scorerId) {
            const l = line(e.scorerId);
            l.goals++;
            l.shotsOnGoal++;
            l.shotAttempts++;
            if (e.strength === 'PP') l.ppGoals++;
            if (e.strength === 'SH') l.shGoals++;
            if (gwg && gwg.id === e.id) l.gwGoals++;
            if (first && first.id === e.id) l.firstGoals++;
          }
          for (const a of e.assistIds) line(a).assists++;
        }
        if (countsForPlusMinus(e.strength)) {
          const delta = e.team === 'us' ? 1 : -1;
          for (const id of e.onIce) {
            const l = line(id);
            l.plusMinus = (l.plusMinus ?? 0) + delta;
          }
        }
      } else if (isPenalty(e)) {
        if (e.team === 'us' && e.playerId) line(e.playerId).pim += PENALTY_MINUTES[e.code];
      } else if (isShot(e)) {
        if (e.team === 'us' && e.playerId) {
          const l = line(e.playerId);
          l.shotAttempts++;
          if (e.result === 'raddad') l.shotsOnGoal++;
        }
      }
    }
  }

  for (const l of lines.values()) {
    l.points = l.goals + l.assists;
    l.shootingPct = l.shotsOnGoal > 0 ? l.goals / l.shotsOnGoal : null;
    l.pointsPerGame = l.gp > 0 ? l.points / l.gp : 0;
  }
  return [...lines.values()];
}

/* ------------------------------------------------------------------ */
/* Målvaktsstatistik                                                   */
/* ------------------------------------------------------------------ */

export interface GoalieLine {
  playerId: string;
  gp: number;
  wins: number;
  losses: number;
  shotsAgainst: number;
  goalsAgainst: number;
  saves: number;
  /** 0–1, null utan skott. */
  savePct: number | null;
  /** Insläppta mål per match (60 min). */
  gaa: number | null;
  shutouts: number;
}

/** Statistik för matchens målvakt. Mål i tom bur belastar inte målvakten. */
export function goalieStats(matches: Match[], events: MatchEvent[], f: StatsFilter = {}): GoalieLine[] {
  const selected = filterMatches(matches, f);
  const byMatch = groupEvents(events);
  const lines = new Map<string, GoalieLine>();
  for (const m of selected) {
    if (!m.goalieId) continue;
    const evs = byMatch.get(m.id) ?? [];
    const res = matchResult(m, evs);
    let l = lines.get(m.goalieId);
    if (!l) {
      l = { playerId: m.goalieId, gp: 0, wins: 0, losses: 0, shotsAgainst: 0, goalsAgainst: 0, saves: 0, savePct: null, gaa: null, shutouts: 0 };
      lines.set(m.goalieId, l);
    }
    const ga = evs.filter((e) => isGoal(e) && e.team === 'them' && e.strength !== 'EN').length;
    const enGoals = evs.filter((e) => isGoal(e) && e.team === 'them' && e.strength === 'EN').length;
    const sa = Math.max(teamShotsOnGoal(m, evs, 'them') - enGoals, ga);
    l.gp++;
    if (res.outcome === 'V') l.wins++;
    if (res.outcome === 'F') l.losses++;
    l.goalsAgainst += ga;
    l.shotsAgainst += sa;
    if (ga === 0) l.shutouts++;
  }
  for (const l of lines.values()) {
    l.saves = l.shotsAgainst - l.goalsAgainst;
    l.savePct = l.shotsAgainst > 0 ? l.saves / l.shotsAgainst : null;
    l.gaa = l.gp > 0 ? l.goalsAgainst / l.gp : null;
  }
  return [...lines.values()];
}

/* ------------------------------------------------------------------ */
/* Lagstatistik                                                        */
/* ------------------------------------------------------------------ */

export interface TeamStats {
  gp: number;
  wins: number;
  draws: number;
  losses: number;
  /** Vinster/förluster efter förlängning eller straffar (ingår i wins/losses). */
  extraWins: number;
  extraLosses: number;
  points: number;
  goalsFor: number;
  goalsAgainst: number;
  shotsFor: number;
  shotsAgainst: number;
  shootingPct: number | null;
  savePct: number | null;
  ppGoals: number;
  ppChances: number;
  ppPct: number | null;
  /** Motståndarens powerplaymål mot oss. */
  pkGoalsAgainst: number;
  pkChances: number;
  pkPct: number | null;
  pimFor: number;
  pimAgainst: number;
  faceoffPct: number | null;
  /** Mål för/mot per period (index 0–3). */
  goalsByPeriodFor: number[];
  goalsByPeriodAgainst: number[];
  /** Senaste fem, äldst först. */
  form: Outcome[];
  scoredFirst: { games: number; wins: number };
  concededFirst: { games: number; wins: number };
}

export function teamStats(matches: Match[], events: MatchEvent[], f: StatsFilter = {}): TeamStats {
  const selected = filterMatches(matches, f);
  const byMatch = groupEvents(events);
  const t: TeamStats = {
    gp: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    extraWins: 0,
    extraLosses: 0,
    points: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    shotsFor: 0,
    shotsAgainst: 0,
    shootingPct: null,
    savePct: null,
    ppGoals: 0,
    ppChances: 0,
    ppPct: null,
    pkGoalsAgainst: 0,
    pkChances: 0,
    pkPct: null,
    pimFor: 0,
    pimAgainst: 0,
    faceoffPct: null,
    goalsByPeriodFor: [0, 0, 0, 0],
    goalsByPeriodAgainst: [0, 0, 0, 0],
    form: [],
    scoredFirst: { games: 0, wins: 0 },
    concededFirst: { games: 0, wins: 0 },
  };
  let foWon = 0;
  let foLost = 0;
  let realGoalsFor = 0;
  let realGoalsAgainst = 0;
  const outcomes: Outcome[] = [];

  for (const m of selected) {
    const evs = byMatch.get(m.id) ?? [];
    const res = matchResult(m, evs);
    t.gp++;
    t.points += res.points;
    if (res.outcome === 'V') {
      t.wins++;
      if (res.extra) t.extraWins++;
    } else if (res.outcome === 'F') {
      t.losses++;
      if (res.extra) t.extraLosses++;
    } else t.draws++;
    outcomes.push(res.outcome);
    t.goalsFor += res.goalsFor;
    t.goalsAgainst += res.goalsAgainst;
    t.shotsFor += teamShotsOnGoal(m, evs, 'us');
    t.shotsAgainst += teamShotsOnGoal(m, evs, 'them');
    foWon += m.faceoffsWon ?? 0;
    foLost += m.faceoffsLost ?? 0;

    const goals = sortEvents(evs.filter(isGoal));
    if (goals.length > 0) {
      const bucket = goals[0].team === 'us' ? t.scoredFirst : t.concededFirst;
      bucket.games++;
      if (res.outcome === 'V') bucket.wins++;
    }
    for (const g of goals) {
      if (g.team === 'us') {
        realGoalsFor++;
        t.goalsByPeriodFor[g.period - 1]++;
        if (g.strength === 'PP') t.ppGoals++;
      } else {
        realGoalsAgainst++;
        t.goalsByPeriodAgainst[g.period - 1]++;
        if (g.strength === 'PP') t.pkGoalsAgainst++;
      }
    }
    for (const p of evs.filter(isPenalty)) {
      const min = PENALTY_MINUTES[p.code];
      const chance = POWERPLAY_CODES.includes(p.code);
      if (p.team === 'us') {
        t.pimFor += min;
        if (chance) t.pkChances++;
      } else {
        t.pimAgainst += min;
        if (chance) t.ppChances++;
      }
    }
  }

  t.shootingPct = t.shotsFor > 0 ? realGoalsFor / t.shotsFor : null;
  t.savePct = t.shotsAgainst > 0 ? 1 - realGoalsAgainst / t.shotsAgainst : null;
  t.ppPct = t.ppChances > 0 ? t.ppGoals / t.ppChances : null;
  t.pkPct = t.pkChances > 0 ? 1 - t.pkGoalsAgainst / t.pkChances : null;
  t.faceoffPct = foWon + foLost > 0 ? foWon / (foWon + foLost) : null;
  t.form = outcomes.slice(-5);
  return t;
}

/** Per match, för diagram: resultat och skott i datumordning. */
export interface MatchPoint {
  matchId: string;
  date: string;
  opponent: string;
  goalsFor: number;
  goalsAgainst: number;
  shotsFor: number;
  shotsAgainst: number;
  outcome: Outcome;
}

export function matchSeries(matches: Match[], events: MatchEvent[], f: StatsFilter = {}): MatchPoint[] {
  const byMatch = groupEvents(events);
  return filterMatches(matches, f).map((m) => {
    const evs = byMatch.get(m.id) ?? [];
    const r = matchResult(m, evs);
    return {
      matchId: m.id,
      date: m.date,
      opponent: m.opponent,
      goalsFor: r.goalsFor,
      goalsAgainst: r.goalsAgainst,
      shotsFor: teamShotsOnGoal(m, evs, 'us'),
      shotsAgainst: teamShotsOnGoal(m, evs, 'them'),
      outcome: r.outcome,
    };
  });
}

/** En spelares rad per match, för spelarsidan. */
export interface PlayerGameLog {
  match: Match;
  result: MatchResult;
  goals: number;
  assists: number;
  pim: number;
  plusMinus: number | null;
  shotsOnGoal: number;
}

export function playerGameLog(playerId: string, matches: Match[], events: MatchEvent[], f: StatsFilter = {}): PlayerGameLog[] {
  const byMatch = groupEvents(events);
  return filterMatches(matches, f)
    .filter((m) => m.squad.includes(playerId))
    .map((m) => {
      const evs = byMatch.get(m.id) ?? [];
      const [line] = playerStats([{ id: playerId } as Player], [m], evs).filter((l) => l.playerId === playerId);
      return {
        match: m,
        result: matchResult(m, evs),
        goals: line.goals,
        assists: line.assists,
        pim: line.pim,
        plusMinus: line.plusMinus,
        shotsOnGoal: line.shotsOnGoal,
      };
    });
}

/** Poängpar: vilka spelare som oftast gör poäng tillsammans (målskytt + passningar). */
export function pointPairs(matches: Match[], events: MatchEvent[], f: StatsFilter = {}): { a: string; b: string; count: number }[] {
  const ids = new Set(filterMatches(matches, f).map((m) => m.id));
  const counts = new Map<string, number>();
  for (const e of events) {
    if (!ids.has(e.matchId) || !isGoal(e) || e.team !== 'us') continue;
    const involved = [e.scorerId, ...e.assistIds].filter((x): x is string => !!x);
    for (let i = 0; i < involved.length; i++) {
      for (let j = i + 1; j < involved.length; j++) {
        const [a, b] = [involved[i], involved[j]].sort();
        const key = `${a}|${b}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
  }
  return [...counts.entries()]
    .map(([k, count]) => {
      const [a, b] = k.split('|');
      return { a, b, count };
    })
    .sort((x, y) => y.count - x.count);
}
