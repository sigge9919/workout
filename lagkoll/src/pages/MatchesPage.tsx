import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useData } from '../db/hooks';
import { blankMatch, saveMatch } from '../db/repo';
import { MATCH_TYPE_LABEL, dateText } from '../lib/format';
import { matchResult } from '../lib/stats';
import type { Match, MatchEvent } from '../lib/types';
import { MatchFormSheet } from '../components/MatchForm';
import { Button, Card, Empty, OutcomeBadge, PageHeader, Select } from '../components/ui';

export function MatchesPage() {
  const { matches, events, settings, loaded } = useData();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const seasons = useMemo(() => [...new Set([settings.season, ...matches.map((m) => m.season)])].sort().reverse(), [matches, settings.season]);
  const [season, setSeason] = useState(settings.season);

  const inSeason = matches.filter((m) => m.season === season);
  const upcoming = inSeason.filter((m) => m.status === 'planerad').sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));
  const played = inSeason.filter((m) => m.status === 'rapporterad').sort((a, b) => (b.date + (b.time ?? '')).localeCompare(a.date + (a.time ?? '')));

  return (
    <>
      <PageHeader
        title="Matcher"
        action={
          <div className="flex gap-2">
            {seasons.length > 1 && (
              <Select value={season} onChange={(e) => setSeason(e.target.value)} className="w-32">
                {seasons.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
            )}
            <Button variant="primary" onClick={() => setCreating(true)}>
              + Ny match
            </Button>
          </div>
        }
      />

      {loaded && inSeason.length === 0 ? (
        <Empty action={<Button variant="primary" onClick={() => setCreating(true)}>Lägg till första matchen</Button>}>Inga matcher den här säsongen.</Empty>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title={`Kommande (${upcoming.length})`}>
            {upcoming.length === 0 ? <p className="text-muted">Inga planerade matcher.</p> : <MatchList matches={upcoming} events={events} />}
          </Card>
          <Card title={`Spelade (${played.length})`}>
            {played.length === 0 ? <p className="text-muted">Inga rapporterade matcher än.</p> : <MatchList matches={played} events={events} />}
          </Card>
        </div>
      )}

      {creating && (
        <MatchFormSheet
          title="Ny match"
          initial={blankMatch(settings.season)}
          onClose={() => setCreating(false)}
          onSave={async (m) => {
            await saveMatch(m);
            navigate(`/matcher/${m.id}`);
          }}
        />
      )}
    </>
  );
}

export function MatchList({ matches, events }: { matches: Match[]; events: MatchEvent[] }) {
  return (
    <ul className="divide-y divide-line">
      {matches.map((m) => {
        const r = m.status === 'rapporterad' ? matchResult(m, events) : null;
        return (
          <li key={m.id}>
            <Link to={`/matcher/${m.id}`} className="flex items-center gap-3 py-2.5 hover:text-accent">
              {r ? <OutcomeBadge outcome={r.outcome} /> : <span className="h-7 w-7 rounded-md border border-dashed border-line" />}
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">
                  {m.home ? '' : '@ '}
                  {m.opponent}
                </div>
                <div className="text-xs text-muted">
                  {dateText(m.date)}
                  {m.time ? ` ${m.time}` : ''} · {MATCH_TYPE_LABEL[m.type]}
                </div>
              </div>
              {r && (
                <span className="tabular text-lg font-semibold">
                  {r.goalsFor}–{r.goalsAgainst}
                  {r.extra && <span className="ml-1 text-xs text-muted">{m.decision === 'straffar' ? 'str' : 'fl'}</span>}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
