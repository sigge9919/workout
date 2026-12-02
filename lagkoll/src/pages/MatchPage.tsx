import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useData } from '../db/hooks';
import { deleteMatch, saveMatch } from '../db/repo';
import { MATCH_TYPE_LABEL, PENALTY_LABEL, STRENGTH_SHORT, clockToText, dateText, periodLabel, periodLong, playerLabel, signed } from '../lib/format';
import { matchResult, playerStats, sortEvents, teamShotsOnGoal } from '../lib/stats';
import type { Decision, Match, MatchEvent, Period, Player } from '../lib/types';
import { PERIODS } from '../lib/types';
import { EventSheet, PlayerGrid, type EventDraft } from '../components/EventSheet';
import { MatchFormSheet } from '../components/MatchForm';
import { Button, Card, Field, OutcomeBadge, Segmented, Stat } from '../components/ui';

type Tab = 'rapport' | 'trupp' | 'skott' | 'summering';

export function MatchPage() {
  const { id } = useParams();
  const { matches, events, players, playersById, settings, loaded } = useData();
  const navigate = useNavigate();
  const match = matches.find((m) => m.id === id);
  const matchEvents = useMemo(() => sortEvents(events.filter((e) => e.matchId === id)), [events, id]);
  const [tab, setTab] = useState<Tab | null>(null);
  const [editing, setEditing] = useState(false);

  if (!loaded) return null;
  if (!match) {
    return (
      <p className="text-muted">
        Matchen finns inte. <Link to="/matcher" className="text-accent underline">Till matcherna</Link>
      </p>
    );
  }

  // Utan vald trupp börjar man där.
  const activeTab: Tab = tab ?? (match.squad.length === 0 ? 'trupp' : 'rapport');
  const result = matchResult(match, matchEvents);
  const update = (patch: Partial<Match>) => saveMatch({ ...match, ...patch });
  const squadPlayers = match.squad.map((pid) => playersById.get(pid)).filter((p): p is Player => !!p);

  return (
    <>
      <div className="mb-2 text-sm text-muted">
        <Link to="/matcher" className="hover:text-text">
          ← Matcher
        </Link>
      </div>

      <section className="mb-4 rounded-2xl border border-line bg-surface p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
          <span>
            {dateText(match.date)}
            {match.time ? ` ${match.time}` : ''} · {MATCH_TYPE_LABEL[match.type]}
            {match.venue ? ` · ${match.venue}` : ''}
          </span>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
              Ändra
            </Button>
            {match.status === 'planerad' ? (
              <Button size="sm" variant="primary" onClick={() => update({ status: 'rapporterad' })}>
                Klarmarkera
              </Button>
            ) : (
              <Button size="sm" onClick={() => update({ status: 'planerad' })}>
                Öppna igen
              </Button>
            )}
          </div>
        </div>
        <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="truncate text-right text-lg font-semibold sm:text-2xl">{match.home ? settings.teamName : match.opponent}</div>
          <div className="tabular rounded-xl bg-surface-2 px-4 py-2 text-3xl font-bold sm:text-4xl">
            {match.home ? `${result.goalsFor}–${result.goalsAgainst}` : `${result.goalsAgainst}–${result.goalsFor}`}
          </div>
          <div className="truncate text-lg font-semibold sm:text-2xl">{match.home ? match.opponent : settings.teamName}</div>
        </div>
        <div className="mt-2 flex items-center justify-center gap-2 text-sm text-muted">
          {match.status === 'rapporterad' ? (
            <>
              <OutcomeBadge outcome={result.outcome} small />
              {result.extra ? (match.decision === 'straffar' ? 'Avgjord på straffar' : 'Avgjord i förlängning') : 'Slutresultat'} · {result.points} p
            </>
          ) : (
            'Pågår / ej klarmarkerad – räknas inte i statistiken än'
          )}
        </div>
      </section>

      <div className="mb-4 overflow-x-auto">
        <Segmented
          options={[
            { value: 'rapport', label: 'Rapport' },
            { value: 'trupp', label: `Trupp (${match.squad.length})` },
            { value: 'skott', label: 'Skott & avslut' },
            { value: 'summering', label: 'Summering' },
          ]}
          value={activeTab}
          onChange={setTab}
        />
      </div>

      {activeTab === 'rapport' && <ReportTab match={match} events={matchEvents} squad={squadPlayers} playersById={playersById} />}
      {activeTab === 'trupp' && <SquadTab match={match} players={players} update={update} />}
      {activeTab === 'skott' && <ShotsTab match={match} events={matchEvents} update={update} />}
      {activeTab === 'summering' && <SummaryTab match={match} events={matchEvents} squad={squadPlayers} />}

      {editing && (
        <MatchFormSheet
          title="Ändra match"
          initial={match}
          onClose={() => setEditing(false)}
          onSave={async (m) => {
            await saveMatch(m);
            setEditing(false);
          }}
          onDelete={async () => {
            if (!confirm('Radera matchen och alla dess händelser? Det går inte att ångra.')) return;
            await deleteMatch(match.id);
            navigate('/matcher');
          }}
        />
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */

function ReportTab({ match, events, squad, playersById }: { match: Match; events: MatchEvent[]; squad: Player[]; playersById: Map<string, Player> }) {
  const lastPeriod = (events.at(-1)?.period ?? 1) as Period;
  const [period, setPeriod] = useState<Period>(lastPeriod);
  const [draft, setDraft] = useState<EventDraft | null>(null);
  const [editing, setEditing] = useState<MatchEvent | null>(null);
  const lastClockInPeriod = events.filter((e) => e.period === period).at(-1)?.clock ?? 0;

  const actions: { draft: EventDraft; label: string; cls: string }[] = [
    { draft: { kind: 'goal', team: 'us' }, label: 'Mål vi', cls: 'bg-accent text-ink font-semibold' },
    { draft: { kind: 'goal', team: 'them' }, label: 'Mål de', cls: 'bg-them text-ink font-semibold' },
    { draft: { kind: 'penalty', team: 'us' }, label: 'Utvisning vi', cls: 'border border-line bg-surface-2' },
    { draft: { kind: 'penalty', team: 'them' }, label: 'Utvisning de', cls: 'border border-line bg-surface-2' },
    { draft: { kind: 'shot', team: 'us' }, label: 'Skott vi', cls: 'border border-line bg-surface-2' },
    { draft: { kind: 'shot', team: 'them' }, label: 'Skott de', cls: 'border border-line bg-surface-2' },
  ];

  // Ställning efter varje mål.
  let gf = 0;
  let ga = 0;
  const rows = events.map((e) => {
    if (e.kind === 'goal') {
      if (e.team === 'us') gf++;
      else ga++;
    }
    return { e, score: e.kind === 'goal' ? `${gf}–${ga}` : '' };
  });

  return (
    <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
      <Card title="Registrera">
        <Field label="Period">
          <Segmented options={PERIODS.map((p) => ({ value: p, label: periodLabel(p) }))} value={period} onChange={setPeriod} />
        </Field>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {actions.map((a) => (
            <button key={a.label} type="button" onClick={() => setDraft(a.draft)} className={`min-h-14 rounded-xl px-3 text-base transition hover:brightness-110 ${a.cls}`}>
              {a.label}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">Skott på mål kan också räknas per period under fliken Skott &amp; avslut – det snabbaste sättet om ni inte vill knyta skotten till spelare.</p>
      </Card>

      <Card title={`Händelser (${events.length})`}>
        {events.length === 0 ? (
          <p className="text-muted">Inga händelser än. Använd knapparna för att registrera mål, utvisningar och skott.</p>
        ) : (
          <div className="space-y-4">
            {PERIODS.filter((p) => rows.some((r) => r.e.period === p)).map((p) => (
              <div key={p}>
                <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{periodLong(p)}</h3>
                <ul className="divide-y divide-line">
                  {rows
                    .filter((r) => r.e.period === p)
                    .map(({ e, score }) => (
                      <li key={e.id}>
                        <button type="button" onClick={() => setEditing(e)} className="flex w-full items-center gap-3 py-2 text-left hover:bg-surface-2">
                          <span className="tabular w-12 text-sm text-muted">{clockToText(e.clock)}</span>
                          <EventIcon e={e} />
                          <span className="min-w-0 flex-1 truncate">
                            <EventText e={e} playersById={playersById} />
                          </span>
                          {score && <span className="tabular font-semibold">{score}</span>}
                        </button>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Card>

      {draft && (
        <EventSheet
          key={`${draft.kind}-${draft.team}`}
          matchId={match.id}
          draft={draft}
          defaultPeriod={period}
          defaultClock={lastClockInPeriod}
          squad={squad}
          onClose={() => setDraft(null)}
        />
      )}
      {editing && (
        <EventSheet
          key={editing.id}
          matchId={match.id}
          existing={editing}
          defaultPeriod={editing.period}
          defaultClock={editing.clock}
          squad={squad}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function EventIcon({ e }: { e: MatchEvent }) {
  const color = e.team === 'us' ? 'text-accent' : 'text-them';
  const sym = e.kind === 'goal' ? '●' : e.kind === 'penalty' ? '▮' : '○';
  return <span className={`w-4 text-center ${color}`}>{sym}</span>;
}

function EventText({ e, playersById }: { e: MatchEvent; playersById: Map<string, Player> }) {
  const name = (pid?: string) => (pid ? playerLabel(playersById.get(pid)) : undefined);
  if (e.kind === 'goal') {
    const tag = STRENGTH_SHORT[e.strength];
    if (e.team === 'them') return <>Mål motståndaren{tag && <span className="ml-1 text-xs text-muted">{tag}</span>}</>;
    const assists = e.assistIds.map(name).join(', ');
    return (
      <>
        <span className="font-medium">{name(e.scorerId) ?? 'Mål (okänd skytt)'}</span>
        {assists && <span className="text-muted"> ({assists})</span>}
        {tag && <span className="ml-1 text-xs text-muted">{tag}</span>}
      </>
    );
  }
  if (e.kind === 'penalty') {
    const who = e.team === 'us' ? (name(e.playerId) ?? 'Lagstraff') : 'Motståndaren';
    return (
      <>
        {who} <span className="text-muted">· {PENALTY_LABEL[e.code]}{e.reason ? `, ${e.reason.toLowerCase()}` : ''}</span>
      </>
    );
  }
  const res = { raddad: 'räddat', utanfor: 'utanför', blockerad: 'blockerat' }[e.result];
  return (
    <span className="text-muted">
      Skott {e.team === 'us' ? (name(e.playerId) ?? '') : 'motståndaren'} · {res}
    </span>
  );
}

/* ------------------------------------------------------------------ */

function SquadTab({ match, players, update }: { match: Match; players: Player[]; update: (p: Partial<Match>) => void }) {
  const available = players.filter((p) => p.active || match.squad.includes(p.id));
  const goalies = available.filter((p) => p.position === 'MV' && match.squad.includes(p.id));

  const toggle = (pid: string) => {
    const on = match.squad.includes(pid);
    const squad = on ? match.squad.filter((x) => x !== pid) : [...match.squad, pid];
    const patch: Partial<Match> = { squad };
    if (on && match.goalieId === pid) patch.goalieId = undefined;
    // Första målvakten som tas ut blir startmålvakt.
    const p = players.find((x) => x.id === pid);
    if (!on && p?.position === 'MV' && !match.goalieId) patch.goalieId = pid;
    update(patch);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
      <Card
        title={`Uttagna ${match.squad.length} av ${available.length}`}
        action={
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => update({ squad: available.map((p) => p.id), goalieId: match.goalieId ?? available.find((p) => p.position === 'MV')?.id })}>
              Alla
            </Button>
            <Button size="sm" variant="ghost" onClick={() => update({ squad: [], goalieId: undefined })}>
              Ingen
            </Button>
          </div>
        }
      >
        {available.length === 0 ? (
          <p className="text-muted">
            Truppen är tom. <Link to="/trupp" className="text-accent underline">Lägg till spelare</Link> först.
          </p>
        ) : (
          <PlayerGrid label="Tryck för att ta ut eller stryka" players={available} selected={match.squad} onToggle={toggle} />
        )}
      </Card>
      <Card title="Målvakt">
        {goalies.length === 0 ? (
          <p className="text-sm text-muted">Ta ut en målvakt (position MV) för att få målvaktsstatistik.</p>
        ) : (
          <div className="grid gap-2">
            {goalies.map((g) => (
              <label key={g.id} className="flex items-center gap-2">
                <input type="radio" name="goalie" checked={match.goalieId === g.id} onChange={() => update({ goalieId: g.id })} />
                {playerLabel(g)}
              </label>
            ))}
            <p className="mt-1 text-xs text-muted">Målvakten som står matchen får skotten och målen emot sig i statistiken.</p>
          </div>
        )}
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Counter({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-1">
      <button type="button" className="h-10 w-10 rounded-lg border border-line bg-surface-2 text-lg hover:bg-line" onClick={() => onChange(Math.max(0, value - 1))} aria-label="Minska">
        −
      </button>
      <span className="tabular w-9 text-center text-lg font-semibold">{value}</span>
      <button type="button" className="h-10 w-10 rounded-lg border border-line bg-surface-2 text-lg hover:bg-line" onClick={() => onChange(value + 1)} aria-label="Öka">
        +
      </button>
    </div>
  );
}

function ShotsTab({ match, events, update }: { match: Match; events: MatchEvent[]; update: (p: Partial<Match>) => void }) {
  const setShot = (key: 'shotsFor' | 'shotsAgainst', i: number, v: number) => {
    const arr = [...match[key]];
    arr[i] = v;
    update({ [key]: arr });
  };
  const goalsIn = (team: 'us' | 'them', p: number) => events.filter((e) => e.kind === 'goal' && e.team === team && e.period === p).length;
  const result = matchResult(match, events);
  const tied = events.filter((e) => e.kind === 'goal' && e.team === 'us').length === events.filter((e) => e.kind === 'goal' && e.team === 'them').length;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Skott på mål per period (inkl. mål)">
        <table className="w-full">
          <thead>
            <tr className="text-left text-sm text-muted">
              <th className="pb-2 font-normal">Period</th>
              <th className="pb-2 font-normal">Vi</th>
              <th className="pb-2 font-normal">De</th>
            </tr>
          </thead>
          <tbody>
            {PERIODS.map((p, i) => (
              <tr key={p}>
                <td className="py-1.5">{periodLong(p)}</td>
                <td>
                  <Counter value={match.shotsFor[i] ?? 0} onChange={(v) => setShot('shotsFor', i, v)} />
                  <span className="text-xs text-muted">{goalsIn('us', p)} mål</span>
                </td>
                <td>
                  <Counter value={match.shotsAgainst[i] ?? 0} onChange={(v) => setShot('shotsAgainst', i, v)} />
                  <span className="text-xs text-muted">{goalsIn('them', p)} mål</span>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-line font-semibold">
              <td className="pt-2">Totalt</td>
              <td className="tabular pt-2">{teamShotsOnGoal(match, events, 'us')}</td>
              <td className="tabular pt-2">{teamShotsOnGoal(match, events, 'them')}</td>
            </tr>
          </tfoot>
        </table>
        <p className="mt-2 text-xs text-muted">Är räkningen lägre än antalet registrerade skott och mål används det högre värdet.</p>
      </Card>

      <div className="grid gap-4">
        <Card title="Tekningar">
          <div className="flex flex-wrap gap-6">
            <Field label="Vunna">
              <Counter value={match.faceoffsWon ?? 0} onChange={(v) => update({ faceoffsWon: v })} />
            </Field>
            <Field label="Förlorade">
              <Counter value={match.faceoffsLost ?? 0} onChange={(v) => update({ faceoffsLost: v })} />
            </Field>
          </div>
        </Card>
        <Card title="Avgörande">
          <Segmented<Decision>
            options={[
              { value: 'ordinarie', label: 'Ordinarie tid' },
              { value: 'forlangning', label: 'Förlängning' },
              { value: 'straffar', label: 'Straffar' },
            ]}
            value={match.decision}
            onChange={(decision) => update({ decision, shootoutWinner: decision === 'straffar' ? (match.shootoutWinner ?? 'us') : undefined })}
          />
          {match.decision === 'straffar' && (
            <div className="mt-3">
              <Field label="Vem vann straffläggningen?">
                <Segmented
                  options={[
                    { value: 'us', label: 'Vi' },
                    { value: 'them', label: 'De' },
                  ]}
                  value={match.shootoutWinner ?? 'us'}
                  onChange={(shootoutWinner) => update({ shootoutWinner })}
                />
              </Field>
              {!tied && <p className="mt-2 text-xs text-loss">Straffar räknas bara om målen under matchtid är lika.</p>}
            </div>
          )}
          <p className="mt-3 text-sm text-muted">
            Poäng: {result.points} (3 vid vinst, 2 vid vinst efter förlängning/straffar, 1 vid oavgjort eller förlust efter förlängning/straffar).
          </p>
        </Card>
        <Card title="Anteckningar">
          <textarea
            defaultValue={match.notes ?? ''}
            onBlur={(e) => update({ notes: e.target.value || undefined })}
            rows={4}
            className="w-full rounded-xl border border-line bg-surface-2 p-3 text-sm focus:border-accent focus:outline-none"
            placeholder="Vad fungerade? Vad tar vi med till träningen?"
          />
        </Card>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function SummaryTab({ match, events, squad }: { match: Match; events: MatchEvent[]; squad: Player[] }) {
  const lines = new Map(playerStats(squad, [{ ...match, status: 'rapporterad' }], events).map((l) => [l.playerId, l]));
  const r = matchResult(match, events);
  const sf = teamShotsOnGoal(match, events, 'us');
  const sa = teamShotsOnGoal(match, events, 'them');
  const ppG = events.filter((e) => e.kind === 'goal' && e.team === 'us' && e.strength === 'PP').length;
  const ppC = events.filter((e) => e.kind === 'penalty' && e.team === 'them' && e.code !== '10').length;
  const goalieGa = events.filter((e) => e.kind === 'goal' && e.team === 'them' && e.strength !== 'EN').length;
  const enAgainst = events.filter((e) => e.kind === 'goal' && e.team === 'them' && e.strength === 'EN').length;
  const goalieSa = Math.max(sa - enAgainst, goalieGa);
  const outfield = squad.filter((p) => p.position !== 'MV');
  const sorted = [...outfield].sort((a, b) => (lines.get(b.id)?.points ?? 0) - (lines.get(a.id)?.points ?? 0) || (lines.get(b.id)?.goals ?? 0) - (lines.get(a.id)?.goals ?? 0));

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Skott på mål" value={`${sf}–${sa}`} />
        <Stat label="Skotteffektivitet" value={sf ? `${Math.round(((r.goalsFor - (match.decision === 'straffar' && match.shootoutWinner === 'us' ? 1 : 0)) / sf) * 100)} %` : '–'} />
        <Stat label="Powerplay" value={`${ppG}/${ppC}`} />
        <Stat label="Räddningar MV" value={goalieSa ? `${goalieSa - goalieGa}/${goalieSa}` : '–'} />
      </div>
      <Card title="Spelare i matchen">
        {squad.length === 0 ? (
          <p className="text-muted">Ingen trupp vald.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabular w-full text-sm">
              <thead>
                <tr className="text-right text-muted">
                  <th className="py-1 text-left font-normal">Spelare</th>
                  <th className="font-normal">M</th>
                  <th className="font-normal">A</th>
                  <th className="font-normal">P</th>
                  <th className="font-normal">+/−</th>
                  <th className="font-normal">SoG</th>
                  <th className="font-normal">UM</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {sorted.map((p) => {
                  const l = lines.get(p.id)!;
                  return (
                    <tr key={p.id} className="text-right">
                      <td className="py-1.5 text-left">
                        <Link to={`/spelare/${p.id}`} className="hover:text-accent">
                          {playerLabel(p)}
                        </Link>
                      </td>
                      <td>{l.goals || ''}</td>
                      <td>{l.assists || ''}</td>
                      <td className="font-semibold">{l.points || ''}</td>
                      <td>{l.plusMinus == null ? '' : signed(l.plusMinus)}</td>
                      <td>{l.shotsOnGoal || ''}</td>
                      <td>{l.pim || ''}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
