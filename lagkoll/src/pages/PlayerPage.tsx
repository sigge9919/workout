import { Link, useParams } from 'react-router-dom';
import { useData } from '../db/hooks';
import { POSITION_LABEL, dateText, dec, pct, signed } from '../lib/format';
import { goalieStats, playerGameLog, playerStats } from '../lib/stats';
import { SingleBarChart } from '../components/Charts';
import { Card, Empty, OutcomeBadge, PageHeader, Stat } from '../components/ui';
import { FilterBar, useStatsFilter } from './StatsPage';

export function PlayerPage() {
  const { id } = useParams();
  const { playersById, matches, events, settings, loaded } = useData();
  const [filter, setFilter] = useStatsFilter(settings.season);
  const player = id ? playersById.get(id) : undefined;
  if (!loaded) return null;
  if (!player || !id) return <p className="text-muted">Spelaren finns inte.</p>;

  const [line] = playerStats([player], matches, events, filter).filter((l) => l.playerId === id);
  const log = playerGameLog(id, matches, events, filter);
  const goalie = player.position === 'MV' ? goalieStats(matches, events, filter).find((g) => g.playerId === id) : undefined;
  const seasons = [...new Set([settings.season, ...matches.map((m) => m.season)])].sort().reverse();

  return (
    <>
      <div className="mb-2 text-sm text-muted">
        <Link to="/statistik" className="hover:text-text">
          ← Statistik
        </Link>
      </div>
      <PageHeader
        title={
          <>
            {player.number != null && <span className="mr-2 text-accent">#{player.number}</span>}
            {player.name}
          </>
        }
        subtitle={`${POSITION_LABEL[player.position]}${player.active ? '' : ' · inaktiv'}`}
      />
      <FilterBar filter={filter} setFilter={setFilter} seasons={seasons} />

      {log.length === 0 ? (
        <div className="mt-4">
          <Empty>Inga rapporterade matcher för spelaren i urvalet.</Empty>
        </div>
      ) : (
        <div className="mt-4 grid gap-4">
          {goalie ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <Stat label="Matcher" value={goalie.gp} />
              <Stat label="Räddningsprocent" value={pct(goalie.savePct)} />
              <Stat label="Insläppta/match" value={dec(goalie.gaa)} />
              <Stat label="Räddningar" value={`${goalie.saves}/${goalie.shotsAgainst}`} />
              <Stat label="Nollor" value={goalie.shutouts} />
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              <Stat label="Matcher" value={line.gp} />
              <Stat label="Mål" value={line.goals} />
              <Stat label="Assist" value={line.assists} />
              <Stat label="Poäng" value={line.points} />
              <Stat label="+/−" value={signed(line.plusMinus)} />
              <Stat label="Poäng/match" value={dec(line.pointsPerGame)} />
              <Stat label="Skott på mål" value={line.shotsOnGoal} />
              <Stat label="Skott%" value={pct(line.shootingPct, 0)} />
              <Stat label="PP-mål" value={line.ppGoals} />
              <Stat label="Matchavgörande" value={line.gwGoals} />
              <Stat label="Första mål" value={line.firstGoals} />
              <Stat label="Utvisningsmin." value={line.pim} />
            </div>
          )}

          {!goalie && (
            <Card title="Poäng per match">
              <SingleBarChart
                name="Poäng"
                data={log.map((g) => ({ label: g.match.date.slice(5).replace('-', '/'), title: `${g.match.opponent}: ${g.goals} mål, ${g.assists} assist`, value: g.goals + g.assists }))}
              />
            </Card>
          )}

          <Card title="Matchlogg">
            <div className="overflow-x-auto">
              <table className="tabular w-full min-w-[30rem] text-sm">
                <thead>
                  <tr className="text-right text-muted">
                    <th className="py-1 text-left font-normal">Match</th>
                    <th className="font-normal">Res.</th>
                    <th className="font-normal">M</th>
                    <th className="font-normal">A</th>
                    <th className="font-normal">P</th>
                    <th className="font-normal">+/−</th>
                    <th className="font-normal">SoG</th>
                    <th className="font-normal">UM</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {[...log].reverse().map((g) => (
                    <tr key={g.match.id} className="text-right">
                      <td className="py-1.5 text-left">
                        <Link to={`/matcher/${g.match.id}`} className="hover:text-accent">
                          <span className="text-muted">{dateText(g.match.date)}</span> {g.match.opponent}
                        </Link>
                      </td>
                      <td>
                        <span className="inline-flex items-center gap-1.5">
                          {g.result.goalsFor}–{g.result.goalsAgainst} <OutcomeBadge outcome={g.result.outcome} small />
                        </span>
                      </td>
                      <td>{g.goals || ''}</td>
                      <td>{g.assists || ''}</td>
                      <td className="font-semibold">{g.goals + g.assists || ''}</td>
                      <td>{g.plusMinus == null ? '' : signed(g.plusMinus)}</td>
                      <td>{g.shotsOnGoal || ''}</td>
                      <td>{g.pim || ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </>
  );
}
