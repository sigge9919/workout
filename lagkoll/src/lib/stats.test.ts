import { describe, expect, it } from 'vitest';
import {
  filterMatches,
  gameWinningGoal,
  goalieStats,
  matchResult,
  playerGameLog,
  playerStats,
  pointPairs,
  teamShotsOnGoal,
  teamStats,
} from './stats';
import type { GoalEvent, Match, MatchEvent, PenaltyEvent, Player, ShotEvent } from './types';

let seq = 0;
const id = () => `id${++seq}`;

function match(over: Partial<Match> = {}): Match {
  return {
    id: id(),
    date: '2026-10-01',
    opponent: 'Motståndare IBK',
    home: true,
    type: 'serie',
    season: '2026/27',
    status: 'rapporterad',
    decision: 'ordinarie',
    squad: ['p1', 'p2', 'p3', 'g1'],
    goalieId: 'g1',
    shotsFor: [0, 0, 0, 0],
    shotsAgainst: [0, 0, 0, 0],
    createdAt: seq,
    ...over,
  };
}

function goal(m: Match, over: Partial<GoalEvent> = {}): GoalEvent {
  return { id: id(), matchId: m.id, kind: 'goal', team: 'us', strength: 'EQ', period: 1, clock: 60, assistIds: [], onIce: [], createdAt: seq, ...over };
}
function pen(m: Match, over: Partial<PenaltyEvent> = {}): PenaltyEvent {
  return { id: id(), matchId: m.id, kind: 'penalty', team: 'us', code: '2', period: 1, clock: 100, createdAt: seq, ...over };
}
function shot(m: Match, over: Partial<ShotEvent> = {}): ShotEvent {
  return { id: id(), matchId: m.id, kind: 'shot', team: 'us', result: 'raddad', period: 1, clock: 30, createdAt: seq, ...over };
}

const players: Player[] = ['p1', 'p2', 'p3', 'g1'].map((pid) => ({ id: pid, name: pid, position: pid === 'g1' ? 'MV' : 'F', active: true, createdAt: 0 }));

describe('matchResult', () => {
  it('ger 3 poäng för vinst i ordinarie tid', () => {
    const m = match();
    const r = matchResult(m, [goal(m), goal(m), goal(m, { team: 'them' })]);
    expect(r).toMatchObject({ goalsFor: 2, goalsAgainst: 1, outcome: 'V', points: 3, extra: false });
  });

  it('ger 1 poäng för oavgjort', () => {
    const m = match();
    expect(matchResult(m, [goal(m), goal(m, { team: 'them' })]).points).toBe(1);
  });

  it('lägger till det avgörande straffmålet och ger 2 respektive 1 poäng', () => {
    const won = match({ decision: 'straffar', shootoutWinner: 'us' });
    expect(matchResult(won, [goal(won), goal(won, { team: 'them' })])).toMatchObject({ goalsFor: 2, goalsAgainst: 1, points: 2, extra: true });
    const lost = match({ decision: 'forlangning' });
    expect(matchResult(lost, [goal(lost, { team: 'them', period: 4 })])).toMatchObject({ outcome: 'F', points: 1 });
  });
});

describe('teamShotsOnGoal', () => {
  it('använder periodräkningen men aldrig färre än målen', () => {
    const m = match({ shotsFor: [5, 4, 3, 0] });
    expect(teamShotsOnGoal(m, [goal(m)], 'us')).toBe(12);
    const empty = match();
    expect(teamShotsOnGoal(empty, [goal(empty), goal(empty)], 'us')).toBe(2);
  });
});

describe('playerStats', () => {
  it('räknar mål, assist, poäng, utvisningar och skott', () => {
    const m = match();
    const events: MatchEvent[] = [
      goal(m, { scorerId: 'p1', assistIds: ['p2', 'p3'] }),
      goal(m, { scorerId: 'p1', assistIds: ['p2'], strength: 'PP' }),
      shot(m, { playerId: 'p1' }),
      shot(m, { playerId: 'p1', result: 'utanfor' }),
      pen(m, { playerId: 'p3', code: '2+2' }),
    ];
    const s = Object.fromEntries(playerStats(players, [m], events).map((l) => [l.playerId, l]));
    expect(s.p1).toMatchObject({ gp: 1, goals: 2, assists: 0, points: 2, ppGoals: 1, shotsOnGoal: 3, shotAttempts: 4 });
    expect(s.p1.shootingPct).toBeCloseTo(2 / 3);
    expect(s.p2).toMatchObject({ assists: 2, points: 2 });
    expect(s.p3).toMatchObject({ assists: 1, pim: 4 });
  });

  it('räknar +/− bara i lika styrka, boxplay och tom bur', () => {
    const m = match();
    const events = [
      goal(m, { onIce: ['p1', 'p2'] }),
      goal(m, { onIce: ['p1'], strength: 'PP' }),
      goal(m, { team: 'them', onIce: ['p1', 'p3'] }),
      goal(m, { team: 'them', onIce: ['p2'], strength: 'PP' }),
    ];
    const s = Object.fromEntries(playerStats(players, [m], events).map((l) => [l.playerId, l]));
    expect(s.p1.plusMinus).toBe(0);
    expect(s.p2.plusMinus).toBe(1);
    expect(s.p3.plusMinus).toBe(-1);
    expect(s.g1.plusMinus).toBeNull();
  });

  it('hittar matchavgörande och första mål', () => {
    const m = match();
    const first = goal(m, { scorerId: 'p1', clock: 10 });
    // Slutresultat 3–2: vårt tredje mål är det matchavgörande.
    const gw = goal(m, { scorerId: 'p2', clock: 500 });
    const events = [first, goal(m, { team: 'them', clock: 100 }), goal(m, { scorerId: 'p3', clock: 200 }), gw, goal(m, { team: 'them', clock: 600 })];
    expect(gameWinningGoal(m, events)?.id).toBe(gw.id);
    const s = Object.fromEntries(playerStats(players, [m], events).map((l) => [l.playerId, l]));
    expect(s.p1.firstGoals).toBe(1);
    expect(s.p2.gwGoals).toBe(1);
  });
});

describe('goalieStats', () => {
  it('räknar räddningsprocent utan mål i tom bur', () => {
    const m = match({ shotsAgainst: [10, 8, 2, 0] });
    const events = [goal(m, { team: 'them' }), goal(m, { team: 'them', strength: 'EN' }), goal(m), goal(m), goal(m)];
    const [g] = goalieStats([m], events);
    expect(g).toMatchObject({ gp: 1, wins: 1, goalsAgainst: 1, shotsAgainst: 19, saves: 18, shutouts: 0 });
    expect(g.savePct).toBeCloseTo(18 / 19);
  });
});

describe('teamStats', () => {
  it('summerar tabellrad, powerplay och boxplay', () => {
    const a = match({ date: '2026-10-01', shotsFor: [10, 0, 0, 0], shotsAgainst: [5, 0, 0, 0] });
    const b = match({ date: '2026-10-08', decision: 'forlangning' });
    const events = [
      goal(a, { strength: 'PP' }),
      goal(a, { period: 2 }),
      pen(a, { team: 'them' }),
      pen(a, { team: 'them', code: '10' }),
      pen(a),
      goal(a, { team: 'them', strength: 'PP', period: 3 }),
      goal(b, { team: 'them', period: 4 }),
    ];
    const t = teamStats([a, b], events);
    expect(t).toMatchObject({ gp: 2, wins: 1, losses: 1, extraLosses: 1, points: 4, goalsFor: 2, goalsAgainst: 2 });
    expect(t).toMatchObject({ ppGoals: 1, ppChances: 1, ppPct: 1, pkChances: 1, pkPct: 0, pimFor: 2, pimAgainst: 12 });
    expect(t.goalsByPeriodFor).toEqual([1, 1, 0, 0]);
    expect(t.goalsByPeriodAgainst).toEqual([0, 0, 1, 1]);
    expect(t.form).toEqual(['V', 'F']);
    expect(t.shootingPct).toBeCloseTo(0.2);
    expect(t.scoredFirst).toEqual({ games: 1, wins: 1 });
  });
});

describe('filter', () => {
  it('tar bara rapporterade matcher och respekterar säsong, typ och senaste N', () => {
    const list = [
      match({ date: '2026-09-01', type: 'traning' }),
      match({ date: '2026-09-10' }),
      match({ date: '2026-09-20' }),
      match({ date: '2026-09-30', status: 'planerad' }),
      match({ date: '2025-10-01', season: '2025/26' }),
    ];
    expect(filterMatches(list, { season: '2026/27' })).toHaveLength(3);
    expect(filterMatches(list, { season: '2026/27', types: ['serie'] })).toHaveLength(2);
    expect(filterMatches(list, { lastN: 2 }).map((m) => m.date)).toEqual(['2026-09-10', '2026-09-20']);
  });
});

describe('playerGameLog och pointPairs', () => {
  it('ger en rad per match och parar ihop poänggörare', () => {
    const m1 = match({ date: '2026-10-01' });
    const m2 = match({ date: '2026-10-05', squad: ['p2'] });
    const events = [goal(m1, { scorerId: 'p1', assistIds: ['p2'] }), goal(m1, { scorerId: 'p2', assistIds: ['p1', 'p3'] })];
    const log = playerGameLog('p1', [m1, m2], events);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ goals: 1, assists: 1 });
    const pairs = pointPairs([m1, m2], events);
    expect(pairs[0]).toEqual({ a: 'p1', b: 'p2', count: 2 });
  });
});

import { currentSeason, parseClock } from './format';

describe('format', () => {
  it('räknar ut säsong från datum', () => {
    expect(currentSeason(new Date('2026-12-02'))).toBe('2026/27');
    expect(currentSeason(new Date('2027-03-15'))).toBe('2026/27');
    expect(currentSeason(new Date('2027-08-01'))).toBe('2027/28');
  });
  it('tolkar matchklocka', () => {
    expect(parseClock('12:34')).toBe(754);
    expect(parseClock('1234')).toBe(754);
    expect(parseClock('5')).toBe(300);
    expect(parseClock('12:60')).toBeNull();
    expect(parseClock('21:00')).toBeNull();
    expect(parseClock('8:00', 10)).toBe(480);
  });
});

import { buildDemo } from './demo';

describe('exempeldata', () => {
  it('ger en rimlig säsong som statistiken klarar', () => {
    const d = buildDemo(new Date('2026-12-02'));
    const t = teamStats(d.matches, d.events, { season: d.season });
    expect(t.gp).toBe(10);
    expect(t.wins + t.draws + t.losses).toBe(10);
    const top = playerStats(d.players, d.matches, d.events).sort((a, b) => b.points - a.points)[0];
    expect(top.points).toBeGreaterThan(0);
  });
});
