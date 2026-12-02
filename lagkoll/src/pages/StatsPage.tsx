import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../db/hooks';
import { MATCH_TYPE_LABEL, dec, pct, periodLabel, playerLabel, signed } from '../lib/format';
import { filterMatches, goalieStats, matchSeries, playerStats, pointPairs, teamStats, type PlayerLine, type StatsFilter } from '../lib/stats';
import type { MatchType, Player } from '../lib/types';
import { PairBarChart } from '../components/Charts';
import { Button, Card, Chip, Empty, OutcomeBadge, PageHeader, Segmented, Select, Stat } from '../components/ui';

type Tab = 'spelare' | 'malvakter' | 'lag';

export function StatsPage() {
  const data = useData();
  const [tab, setTab] = useState<Tab>('spelare');
  const [filter, setFilter] = useStatsFilter(data.settings.season);
  const count = filterMatches(data.matches, filter).length;

  return (
    <>
      <PageHeader title="Statistik" subtitle={`${count} rapporterade matcher i urvalet`} />
      <FilterBar filter={filter} setFilter={setFilter} seasons={[...new Set([data.settings.season, ...data.matches.map((m) => m.season)])].sort().reverse()} />
      <div className="my-4">
        <Segmented
          options={[
            { value: 'spelare', label: 'Spelare' },
            { value: 'malvakter', label: 'Målvakter' },
            { value: 'lag', label: 'Lag' },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>
      {count === 0 ? (
        <Empty>Inga rapporterade matcher matchar urvalet. En match räknas när den är klarmarkerad.</Empty>
      ) : tab === 'spelare' ? (
        <PlayerTable filter={filter} />
      ) : tab === 'malvakter' ? (
        <GoalieTable filter={filter} />
      ) : (
        <TeamView filter={filter} />
      )}
    </>
  );
}

export function useStatsFilter(season: string) {
  return useState<StatsFilter>({ season, types: ['serie', 'cup'] });
}

export function FilterBar({ filter, setFilter, seasons }: { filter: StatsFilter; setFilter: (f: StatsFilter) => void; seasons: string[] }) {
  const types = filter.types ?? [];
  const toggleType = (t: MatchType) => setFilter({ ...filter, types: types.includes(t) ? types.filter((x) => x !== t) : [...types, t] });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={filter.season ?? ''} onChange={(e) => setFilter({ ...filter, season: e.target.value || undefined })} className="w-36">
        {seasons.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
        <option value="">Alla säsonger</option>
      </Select>
      {(Object.keys(MATCH_TYPE_LABEL) as MatchType[]).map((t) => (
        <Chip key={t} active={types.includes(t)} onClick={() => toggleType(t)}>
          {MATCH_TYPE_LABEL[t]}
        </Chip>
      ))}
      <Segmented
        size="sm"
        options={[
          { value: 0, label: 'Alla' },
          { value: 5, label: '5 senaste' },
          { value: 10, label: '10 senaste' },
        ]}
        value={filter.lastN ?? 0}
        onChange={(lastN) => setFilter({ ...filter, lastN: lastN || undefined })}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */

type Col = { key: keyof PlayerLine; label: string; title: string; fmt?: (l: PlayerLine) => string };

const COLS: Col[] = [
  { key: 'gp', label: 'GP', title: 'Spelade matcher' },
  { key: 'goals', label: 'M', title: 'Mål' },
  { key: 'assists', label: 'A', title: 'Assist' },
  { key: 'points', label: 'P', title: 'Poäng' },
  { key: 'pointsPerGame', label: 'P/GP', title: 'Poäng per match', fmt: (l) => dec(l.gp ? l.pointsPerGame : null) },
  { key: 'plusMinus', label: '+/−', title: 'Plus/minus (lika styrka, boxplay och tom bur)', fmt: (l) => signed(l.plusMinus) },
  { key: 'pim', label: 'UM', title: 'Utvisningsminuter' },
  { key: 'shotsOnGoal', label: 'SoG', title: 'Skott på mål (inkl. mål)' },
  { key: 'shootingPct', label: 'S%', title: 'Andel skott på mål som blev mål', fmt: (l) => pct(l.shootingPct, 0) },
  { key: 'ppGoals', label: 'PPM', title: 'Powerplaymål' },
  { key: 'shGoals', label: 'BPM', title: 'Boxplaymål' },
  { key: 'gwGoals', label: 'GWG', title: 'Matchavgörande mål' },
];

function PlayerTable({ filter }: { filter: StatsFilter }) {
  const { players, playersById, matches, events } = useData();
  const [sort, setSort] = useState<{ key: keyof PlayerLine; desc: boolean }>({ key: 'points', desc: true });
  const lines = useMemo(() => {
    const outfield = players.filter((p) => p.position !== 'MV');
    return playerStats(outfield, matches, events, filter).filter((l) => l.gp > 0 && playersById.get(l.playerId)?.position !== 'MV');
  }, [players, playersById, matches, events, filter]);

  const sorted = [...lines].sort((a, b) => {
    const av = (a[sort.key] as number | null) ?? -Infinity;
    const bv = (b[sort.key] as number | null) ?? -Infinity;
    const d = sort.desc ? bv - av : av - bv;
    return d || b.points - a.points || b.goals - a.goals;
  });

  const exportCsv = () => {
    const head = ['Nummer', 'Namn', ...COLS.map((c) => c.label)];
    const rows = sorted.map((l) => {
      const p = playersById.get(l.playerId);
      return [p?.number ?? '', p?.name ?? '', ...COLS.map((c) => (c.fmt ? c.fmt(l) : String(l[c.key] ?? '')))];
    });
    downloadCsv('spelarstatistik.csv', [head, ...rows]);
  };

  if (lines.length === 0) return <Empty>Inga spelare har matcher i urvalet. Välj trupp i matcherna för att få spelarstatistik.</Empty>;

  return (
    <Card
      title="Utespelare"
      action={
        <Button size="sm" variant="ghost" onClick={exportCsv}>
          Exportera CSV
        </Button>
      }
    >
      <div className="-mx-4 overflow-x-auto sm:mx-0">
        <table className="tabular w-full min-w-[42rem] text-sm">
          <thead>
            <tr className="text-right text-muted">
              <th className="sticky left-0 bg-surface py-2 pl-4 text-left font-normal sm:pl-0">Spelare</th>
              {COLS.map((c) => (
                <th key={c.key} title={c.title} className="px-1.5 font-normal">
                  <button
                    type="button"
                    onClick={() => setSort({ key: c.key, desc: sort.key === c.key ? !sort.desc : true })}
                    className={`hover:text-text ${sort.key === c.key ? 'font-semibold text-accent' : ''}`}
                  >
                    {c.label}
                    {sort.key === c.key ? (sort.desc ? ' ↓' : ' ↑') : ''}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {sorted.map((l) => (
              <tr key={l.playerId} className="text-right hover:bg-surface-2">
                <td className="sticky left-0 bg-surface py-2 pl-4 text-left sm:pl-0">
                  <Link to={`/spelare/${l.playerId}`} className="hover:text-accent">
                    {playerLabel(playersById.get(l.playerId))}
                  </Link>
                </td>
                {COLS.map((c) => (
                  <td key={c.key} className={`px-1.5 ${c.key === sort.key ? 'font-semibold' : ''}`}>
                    {c.fmt ? c.fmt(l) : String(l[c.key] ?? '')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted">Tryck på en kolumnrubrik för att sortera. +/− visas bara för matcher där spelare på plan registrerats vid målen.</p>
    </Card>
  );
}

function GoalieTable({ filter }: { filter: StatsFilter }) {
  const { playersById, matches, events } = useData();
  const lines = goalieStats(matches, events, filter).sort((a, b) => b.gp - a.gp);
  if (lines.length === 0) return <Empty>Ingen målvakt är vald i matcherna i urvalet.</Empty>;
  return (
    <Card title="Målvakter">
      <div className="overflow-x-auto">
        <table className="tabular w-full min-w-[32rem] text-sm">
          <thead>
            <tr className="text-right text-muted">
              <th className="py-2 text-left font-normal">Målvakt</th>
              <th className="font-normal" title="Matcher">GP</th>
              <th className="font-normal" title="Vinster">V</th>
              <th className="font-normal" title="Förluster">F</th>
              <th className="font-normal" title="Skott emot">SE</th>
              <th className="font-normal" title="Räddningar">R</th>
              <th className="font-normal" title="Insläppta mål">IM</th>
              <th className="font-normal" title="Räddningsprocent">R%</th>
              <th className="font-normal" title="Insläppta mål per match">IM/GP</th>
              <th className="font-normal" title="Hållna nollor">Nollor</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {lines.map((l) => (
              <tr key={l.playerId} className="text-right">
                <td className="py-2 text-left">
                  <Link to={`/spelare/${l.playerId}`} className="hover:text-accent">
                    {playerLabel(playersById.get(l.playerId))}
                  </Link>
                </td>
                <td>{l.gp}</td>
                <td>{l.wins}</td>
                <td>{l.losses}</td>
                <td>{l.shotsAgainst}</td>
                <td>{l.saves}</td>
                <td>{l.goalsAgainst}</td>
                <td className="font-semibold">{pct(l.savePct)}</td>
                <td>{dec(l.gaa)}</td>
                <td>{l.shutouts}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted">Mål i tom bur räknas inte mot målvakten.</p>
    </Card>
  );
}

function TeamView({ filter }: { filter: StatsFilter }) {
  const { matches, events, playersById, settings } = useData();
  const t = teamStats(matches, events, filter);
  const series = matchSeries(matches, events, filter);
  const pairs = pointPairs(matches, events, filter).slice(0, 6);
  const name = (id: string) => (playersById.get(id) as Player | undefined)?.name ?? 'Okänd';

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        <Stat label="Matcher" value={t.gp} />
        <Stat label="V–O–F" value={`${t.wins}–${t.draws}–${t.losses}`} hint={`Varav ${t.extraWins} vinster och ${t.extraLosses} förluster efter förlängning/straffar`} />
        <Stat label="Poäng" value={t.points} />
        <Stat label="Målskillnad" value={`${t.goalsFor}–${t.goalsAgainst}`} />
        <Stat label="Skott på mål" value={`${t.shotsFor}–${t.shotsAgainst}`} />
        <Stat label="Poäng/match" value={dec(t.gp ? t.points / t.gp : null)} />
        <Stat label="Skotteffektivitet" value={pct(t.shootingPct)} />
        <Stat label="Räddningsprocent" value={pct(t.savePct)} />
        <Stat label="Powerplay" value={pct(t.ppPct)} hint={`${t.ppGoals} mål på ${t.ppChances} utvisningar`} />
        <Stat label="Boxplay" value={pct(t.pkPct)} hint={`${t.pkGoalsAgainst} insläppta på ${t.pkChances} utvisningar`} />
        <Stat label="Utvisningsmin." value={`${t.pimFor}–${t.pimAgainst}`} />
        <Stat label="Tekningar" value={pct(t.faceoffPct, 0)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card title="Mål per match">
          <PairBarChart
            data={series.map((s) => ({ label: s.date.slice(5).replace('-', '/'), title: `${s.opponent} ${s.goalsFor}–${s.goalsAgainst}`, us: s.goalsFor, them: s.goalsAgainst }))}
            usLabel={settings.teamName}
            themLabel="Motståndare"
          />
        </Card>
        <Card title="Mål per period">
          <PairBarChart
            data={[0, 1, 2, 3]
              .filter((i) => i < 3 || t.goalsByPeriodFor[3] + t.goalsByPeriodAgainst[3] > 0)
              .map((i) => ({ label: periodLabel(i + 1), us: t.goalsByPeriodFor[i], them: t.goalsByPeriodAgainst[i] }))}
            usLabel="Gjorda"
            themLabel="Insläppta"
          />
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card title="Form">
          <div className="flex gap-1.5">
            {t.form.map((o, i) => (
              <OutcomeBadge key={i} outcome={o} />
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">De fem senaste matcherna, äldst till vänster.</p>
        </Card>
        <Card title="Första målet">
          <p className="text-sm">
            Gjorde 1–0: <b>{t.scoredFirst.wins}</b> vinster på {t.scoredFirst.games} matcher
          </p>
          <p className="mt-1 text-sm">
            Släppte in 0–1: <b>{t.concededFirst.wins}</b> vinster på {t.concededFirst.games} matcher
          </p>
        </Card>
        <Card title="Poängpar">
          {pairs.length === 0 ? (
            <p className="text-sm text-muted">Inga mål med passningar än.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {pairs.map((p) => (
                <li key={`${p.a}${p.b}`} className="flex justify-between gap-2">
                  <span className="truncate">
                    {name(p.a)} + {name(p.b)}
                  </span>
                  <span className="tabular font-semibold">{p.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
