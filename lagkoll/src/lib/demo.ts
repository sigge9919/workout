import { db, type LagkollDB } from '../db/db';
import { blankMatch, newId, saveSettings } from '../db/repo';
import { currentSeason } from './format';
import type { GoalEvent, Match, MatchEvent, Period, Player, Position, Strength } from './types';

/** Enkel deterministisk slump så att exempeldatan blir likadan varje gång. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const ROSTER: [number, string, Position][] = [
  [1, 'Elsa Lind', 'MV'],
  [30, 'Maja Holm', 'MV'],
  [3, 'Ida Berg', 'B'],
  [5, 'Saga Ek', 'B'],
  [8, 'Nora Sjö', 'B'],
  [14, 'Tove Ås', 'B'],
  [7, 'Alva Strand', 'C'],
  [17, 'Wilma Dahl', 'C'],
  [9, 'Ebba Lund', 'F'],
  [10, 'Klara Vik', 'F'],
  [11, 'Freja Moberg', 'F'],
  [19, 'Ella Nyberg', 'F'],
  [21, 'Stina Falk', 'F'],
  [23, 'Hanna Björk', 'F'],
];

const OPPONENTS = ['Norrby IBK', 'Ängsvik IF', 'Kustens IBS', 'Skogsberga IBF', 'Västra Hamnens IK', 'Sjöstads IBK'];

export function buildDemo(today = new Date()): { players: Player[]; matches: Match[]; events: MatchEvent[]; season: string } {
  const r = rng(42);
  const pick = <T,>(arr: T[]) => arr[Math.floor(r() * arr.length)];
  const season = currentSeason(today);
  const players: Player[] = ROSTER.map(([number, name, position], i) => ({ id: newId(), name, number, position, active: true, createdAt: i }));
  const outfield = players.filter((p) => p.position !== 'MV');
  const goalies = players.filter((p) => p.position === 'MV');
  // Forwards gör fler poäng än backar.
  const weighted = outfield.flatMap((p) => (p.position === 'B' ? [p] : [p, p, p]));
  const matches: Match[] = [];
  const events: MatchEvent[] = [];

  for (let i = 0; i < 12; i++) {
    const d = new Date(today);
    d.setDate(d.getDate() - (11 - i) * 7 + 3);
    const played = i < 10;
    const m = blankMatch(season, {
      date: d.toISOString().slice(0, 10),
      time: pick(['13:00', '15:30', '18:00']),
      opponent: OPPONENTS[i % OPPONENTS.length],
      home: i % 2 === 0,
      type: i === 4 ? 'cup' : 'serie',
      status: played ? 'rapporterad' : 'planerad',
      createdAt: i,
    });
    matches.push(m);
    if (!played) continue;

    m.squad = players.map((p) => p.id).filter(() => r() > 0.1);
    m.goalieId = goalies.find((g) => m.squad.includes(g.id))?.id ?? goalies[0].id;
    if (!m.squad.includes(m.goalieId)) m.squad.push(m.goalieId);
    const inSquad = weighted.filter((p) => m.squad.includes(p.id));
    m.faceoffsWon = 8 + Math.floor(r() * 10);
    m.faceoffsLost = 8 + Math.floor(r() * 10);

    let created = 0;
    const at = (period: Period) => ({ id: newId(), matchId: m.id, period, clock: Math.floor(r() * 1200), createdAt: created++ });
    for (const period of [1, 2, 3] as Period[]) {
      m.shotsFor[period - 1] = 6 + Math.floor(r() * 8);
      m.shotsAgainst[period - 1] = 5 + Math.floor(r() * 8);
      const ourGoals = Math.floor(r() * 3.2);
      const theirGoals = Math.floor(r() * 2.6);
      for (let g = 0; g < ourGoals; g++) {
        const scorer = pick(inSquad);
        const assists = [...new Set([pick(inSquad), pick(inSquad)])].filter((p) => p.id !== scorer.id).slice(0, r() > 0.25 ? 2 : 1);
        const strength: Strength = r() < 0.18 ? 'PP' : r() < 0.05 ? 'SH' : 'EQ';
        const onIce = [...new Set([scorer.id, ...assists.map((a) => a.id), ...[pick(inSquad), pick(inSquad), pick(inSquad)].map((p) => p.id)])].slice(0, 5);
        events.push({ ...at(period), kind: 'goal', team: 'us', strength, scorerId: scorer.id, assistIds: assists.map((a) => a.id), onIce } as GoalEvent);
      }
      for (let g = 0; g < theirGoals; g++) {
        const strength: Strength = r() < 0.15 ? 'PP' : 'EQ';
        const onIce = [...new Set([pick(inSquad), pick(inSquad), pick(inSquad), pick(inSquad), pick(inSquad)].map((p) => p.id))];
        events.push({ ...at(period), kind: 'goal', team: 'them', strength, assistIds: [], onIce } as GoalEvent);
      }
      if (r() < 0.6) events.push({ ...at(period), kind: 'penalty', team: 'us', code: r() < 0.9 ? '2' : '5', playerId: pick(inSquad).id, reason: pick(['Slag', 'Hakning', 'Fasthållning', 'Hög klubba']) });
      if (r() < 0.6) events.push({ ...at(period), kind: 'penalty', team: 'them', code: '2', reason: pick(['Slag', 'Obstruktion', 'Felaktigt avstånd']) });
      for (let s = 0; s < 3; s++) events.push({ ...at(period), kind: 'shot', team: 'us', result: pick(['raddad', 'utanfor', 'blockerad'] as const), playerId: pick(inSquad).id });
    }
  }
  return { players, matches, events, season };
}

export async function loadDemoData(d: LagkollDB = db) {
  const demo = buildDemo();
  await d.transaction('rw', [d.players, d.matches, d.events, d.settings], async () => {
    await d.players.bulkPut(demo.players);
    await d.matches.bulkPut(demo.matches);
    await d.events.bulkPut(demo.events);
    await saveSettings({ teamName: 'IBK Exempel', season: demo.season }, d);
  });
}
