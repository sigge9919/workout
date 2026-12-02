import { Link } from 'react-router-dom';
import { useData } from '../db/hooks';
import { MATCH_TYPE_LABEL, dateText, pct, playerLabel } from '../lib/format';
import { filterMatches, playerStats, teamStats, type StatsFilter } from '../lib/stats';
import { Button, Card, OutcomeBadge, PageHeader, Stat } from '../components/ui';
import { MatchList } from './MatchesPage';

export function OverviewPage() {
  const { settings, players, playersById, matches, events, loaded } = useData();
  if (!loaded) return null;

  const filter: StatsFilter = { season: settings.season, types: ['serie', 'cup'] };
  const t = teamStats(matches, events, filter);
  const today = new Date().toISOString().slice(0, 10);
  const next = matches
    .filter((m) => m.status === 'planerad' && m.date >= today)
    .sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')))[0];
  const unreported = matches.filter((m) => m.status === 'planerad' && m.date < today);
  const recent = filterMatches(matches, { season: settings.season }).slice(-5).reverse();
  const top = playerStats(players.filter((p) => p.position !== 'MV'), matches, events, filter)
    .filter((l) => l.points > 0)
    .sort((a, b) => b.points - a.points || b.goals - a.goals)
    .slice(0, 5);

  const firstRun = players.length === 0 && matches.length === 0;

  return (
    <>
      <PageHeader title={settings.teamName} subtitle={`Säsong ${settings.season} · serie och cup`} />

      {firstRun && (
        <Card className="mb-4 border-accent/40">
          <h2 className="text-lg font-semibold">Kom igång på tre steg</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">
            <li>
              Döp laget under <Link to="/installningar" className="text-accent underline">Inställningar</Link>.
            </li>
            <li>
              Lägg in truppen under <Link to="/trupp" className="text-accent underline">Trupp</Link> – klistra in hela listan på en gång.
            </li>
            <li>
              Skapa en match under <Link to="/matcher" className="text-accent underline">Matcher</Link>, välj trupp och rapportera mål, utvisningar och skott.
            </li>
          </ol>
        </Card>
      )}

      {unreported.length > 0 && (
        <Card className="mb-4 border-accent/40">
          <p>
            {unreported.length === 1 ? 'En match' : `${unreported.length} matcher`} har passerat men är inte klarmarkerad:{' '}
            {unreported.map((m, i) => (
              <span key={m.id}>
                {i > 0 && ', '}
                <Link to={`/matcher/${m.id}`} className="text-accent underline">
                  {m.opponent}
                </Link>
              </span>
            ))}
          </p>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="V–O–F" value={`${t.wins}–${t.draws}–${t.losses}`} />
        <Stat label="Poäng" value={t.points} />
        <Stat label="Mål" value={`${t.goalsFor}–${t.goalsAgainst}`} />
        <Stat label="Powerplay" value={pct(t.ppPct, 0)} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="Nästa match">
          {next ? (
            <Link to={`/matcher/${next.id}`} className="block hover:text-accent">
              <div className="text-xl font-semibold">
                {next.home ? 'Hemma mot' : 'Borta mot'} {next.opponent}
              </div>
              <div className="mt-1 text-muted">
                {dateText(next.date)}
                {next.time ? ` kl ${next.time}` : ''} · {MATCH_TYPE_LABEL[next.type]}
              </div>
              <div className="mt-2 text-sm">{next.squad.length > 0 ? `${next.squad.length} uttagna` : 'Ingen trupp vald än →'}</div>
            </Link>
          ) : (
            <div className="text-muted">
              Ingen planerad match.
              <div className="mt-3">
                <Link to="/matcher">
                  <Button size="sm">Lägg till match</Button>
                </Link>
              </div>
            </div>
          )}
        </Card>

        <Card title="Senaste matcherna" action={t.form.length > 0 && <div className="flex gap-1">{t.form.map((o, i) => <OutcomeBadge key={i} outcome={o} small />)}</div>}>
          {recent.length === 0 ? <p className="text-muted">Inga rapporterade matcher än.</p> : <MatchList matches={recent} events={events} />}
        </Card>

        <Card title="Poängliga" action={<Link to="/statistik" className="text-sm text-accent">Allt →</Link>}>
          {top.length === 0 ? (
            <p className="text-muted">Inga poäng registrerade än.</p>
          ) : (
            <ol className="space-y-1.5">
              {top.map((l, i) => (
                <li key={l.playerId} className="flex items-center gap-3">
                  <span className="w-4 text-muted">{i + 1}</span>
                  <Link to={`/spelare/${l.playerId}`} className="min-w-0 flex-1 truncate hover:text-accent">
                    {playerLabel(playersById.get(l.playerId))}
                  </Link>
                  <span className="tabular text-sm text-muted">
                    {l.goals}+{l.assists}
                  </span>
                  <span className="tabular w-6 text-right font-semibold">{l.points}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </>
  );
}
