import { useState, type ReactNode } from 'react';
import { newId, saveEvent, deleteEvent } from '../db/repo';
import { PENALTY_LABEL, PENALTY_REASONS, STRENGTH_LABEL, clockToText, parseClock, periodLabel } from '../lib/format';
import type { GoalEvent, MatchEvent, PenaltyCode, PenaltyEvent, Period, Player, ShotEvent, ShotResult, Strength, Team } from '../lib/types';
import { PERIODS } from '../lib/types';
import { Button, Field, Input, Segmented, Select, Sheet } from './ui';

export type EventDraft =
  | { kind: 'goal'; team: Team }
  | { kind: 'penalty'; team: Team }
  | { kind: 'shot'; team: Team };

const STRENGTHS: Strength[] = ['EQ', 'PP', 'SH', 'EN', 'PS'];
const CODES: PenaltyCode[] = ['2', '2+2', '5', '10', 'MS'];
const SHOT_RESULTS: { value: ShotResult; label: string }[] = [
  { value: 'raddad', label: 'Räddad' },
  { value: 'utanfor', label: 'Utanför' },
  { value: 'blockerad', label: 'Blockerad' },
];

function blankEvent(matchId: string, draft: EventDraft, period: Period, clock: number): MatchEvent {
  const base = { id: newId(), matchId, period, clock, createdAt: Date.now(), team: draft.team };
  if (draft.kind === 'goal') return { ...base, kind: 'goal', strength: 'EQ', assistIds: [], onIce: [] };
  if (draft.kind === 'penalty') return { ...base, kind: 'penalty', code: '2' };
  return { ...base, kind: 'shot', result: 'raddad' };
}

function title(e: MatchEvent, isNew: boolean): string {
  const verb = isNew ? '' : 'Ändra ';
  const who = e.team === 'us' ? 'vi' : 'motståndaren';
  if (e.kind === 'goal') return `${verb}${isNew ? 'M' : 'm'}ål – ${who}`;
  if (e.kind === 'penalty') return `${verb}${isNew ? 'U' : 'u'}tvisning – ${who}`;
  return `${verb}${isNew ? 'S' : 's'}kott – ${who}`;
}

export function EventSheet({
  matchId,
  draft,
  existing,
  defaultPeriod,
  defaultClock,
  squad,
  onClose,
}: {
  matchId: string;
  draft?: EventDraft;
  existing?: MatchEvent;
  defaultPeriod: Period;
  defaultClock: number;
  /** Spelare att välja bland (matchtruppen). */
  squad: Player[];
  onClose: () => void;
}) {
  const isNew = !existing;
  const [ev, setEv] = useState<MatchEvent>(() => existing ?? blankEvent(matchId, draft!, defaultPeriod, defaultClock));
  const [clockText, setClockText] = useState(clockToText(ev.clock));
  const maxMin = ev.period === 4 ? 10 : 20;
  const clock = parseClock(clockText, maxMin);
  const outfield = squad.filter((p) => p.position !== 'MV');
  const goalies = squad.filter((p) => p.position === 'MV');

  const save = async () => {
    if (clock == null) return;
    await saveEvent({ ...ev, clock });
    onClose();
  };
  const remove = async () => {
    await deleteEvent(ev.id);
    onClose();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={title(ev, isNew)}
      footer={
        <>
          {!isNew && (
            <Button variant="danger" onClick={remove}>
              Radera
            </Button>
          )}
          <div className="flex-1" />
          <Button onClick={onClose}>Avbryt</Button>
          <Button variant="primary" onClick={save} disabled={clock == null}>
            Spara
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Period">
            <Segmented options={PERIODS.map((p) => ({ value: p, label: periodLabel(p) }))} value={ev.period} onChange={(period) => setEv({ ...ev, period })} />
          </Field>
          <Field label="Tid i perioden" hint={clock == null ? `Ange mm:ss, högst ${maxMin}:00` : undefined}>
            <Input
              inputMode="numeric"
              value={clockText}
              onChange={(e) => setClockText(e.target.value)}
              onFocus={(e) => e.target.select()}
              className={`w-24 text-center ${clock == null ? 'border-loss' : ''}`}
            />
          </Field>
        </div>

        {ev.kind === 'goal' && <GoalFields ev={ev} set={setEv} outfield={outfield} goalies={goalies} />}
        {ev.kind === 'penalty' && <PenaltyFields ev={ev} set={setEv} squad={squad} />}
        {ev.kind === 'shot' && <ShotFields ev={ev} set={setEv} squad={outfield} />}
      </div>
    </Sheet>
  );
}

function GoalFields({ ev, set, outfield, goalies }: { ev: GoalEvent; set: (e: MatchEvent) => void; outfield: Player[]; goalies: Player[] }) {
  const toggleAssist = (id: string) => {
    const has = ev.assistIds.includes(id);
    if (has) set({ ...ev, assistIds: ev.assistIds.filter((a) => a !== id) });
    else if (ev.assistIds.length < 2 && id !== ev.scorerId) set({ ...ev, assistIds: [...ev.assistIds, id] });
  };
  const toggleOnIce = (id: string) => {
    const has = ev.onIce.includes(id);
    set({ ...ev, onIce: has ? ev.onIce.filter((x) => x !== id) : [...ev.onIce, id] });
  };
  // Målskytt och passningsläggare var på plan – fyll i dem automatiskt.
  const fillInvolved = () => {
    const ids = [ev.scorerId, ...ev.assistIds].filter((x): x is string => !!x);
    set({ ...ev, onIce: [...new Set([...ev.onIce, ...ids])] });
  };

  return (
    <>
      <Field label="Spelform">
        <Segmented size="sm" options={STRENGTHS.map((s) => ({ value: s, label: STRENGTH_LABEL[s] }))} value={ev.strength} onChange={(strength) => set({ ...ev, strength })} />
      </Field>
      {ev.team === 'us' && (
        <>
          <PlayerGrid
            label="Målskytt"
            players={outfield.length ? outfield : goalies}
            selected={ev.scorerId ? [ev.scorerId] : []}
            onToggle={(id) => set({ ...ev, scorerId: ev.scorerId === id ? undefined : id, assistIds: ev.assistIds.filter((a) => a !== id) })}
          />
          <PlayerGrid
            label={`Assist (${ev.assistIds.length}/2)`}
            players={[...outfield, ...goalies]}
            selected={ev.assistIds}
            disabled={ev.scorerId ? [ev.scorerId] : []}
            onToggle={toggleAssist}
            order
          />
        </>
      )}
      <PlayerGrid
        label={`Egna spelare på plan (${ev.onIce.length}) – för plus/minus`}
        players={outfield}
        selected={ev.onIce}
        onToggle={toggleOnIce}
        action={
          ev.team === 'us' && (ev.scorerId || ev.assistIds.length > 0) ? (
            <button type="button" className="text-xs text-accent" onClick={fillInvolved}>
              + målskytt och assist
            </button>
          ) : undefined
        }
      />
    </>
  );
}

function PenaltyFields({ ev, set, squad }: { ev: PenaltyEvent; set: (e: MatchEvent) => void; squad: Player[] }) {
  return (
    <>
      <Field label="Utvisning">
        <Segmented size="sm" options={CODES.map((c) => ({ value: c, label: PENALTY_LABEL[c] }))} value={ev.code} onChange={(code) => set({ ...ev, code })} />
      </Field>
      <Field label="Orsak">
        <Select value={ev.reason ?? ''} onChange={(e) => set({ ...ev, reason: e.target.value || undefined })}>
          <option value="">Ingen angiven</option>
          {PENALTY_REASONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </Select>
      </Field>
      {ev.team === 'us' && (
        <PlayerGrid
          label="Spelare"
          players={squad}
          selected={ev.playerId ? [ev.playerId] : []}
          onToggle={(id) => set({ ...ev, playerId: ev.playerId === id ? undefined : id })}
        />
      )}
    </>
  );
}

function ShotFields({ ev, set, squad }: { ev: ShotEvent; set: (e: MatchEvent) => void; squad: Player[] }) {
  return (
    <>
      <Field label="Utfall">
        <Segmented options={SHOT_RESULTS} value={ev.result} onChange={(result) => set({ ...ev, result })} />
      </Field>
      {ev.team === 'us' && (
        <PlayerGrid
          label="Skytt"
          players={squad}
          selected={ev.playerId ? [ev.playerId] : []}
          onToggle={(id) => set({ ...ev, playerId: ev.playerId === id ? undefined : id })}
        />
      )}
      <p className="text-xs text-muted">Mål registreras som mål, inte som skott. Räddade skott räknas som skott på mål.</p>
    </>
  );
}

export function PlayerGrid({
  label,
  players,
  selected,
  onToggle,
  disabled = [],
  order,
  action,
}: {
  label: string;
  players: Player[];
  selected: string[];
  onToggle: (id: string) => void;
  disabled?: string[];
  /** Visa ordningsnummer på valda (t.ex. första/andra assist). */
  order?: boolean;
  action?: ReactNode;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-sm text-muted">{label}</span>
        {action}
      </div>
      {players.length === 0 ? (
        <p className="text-sm text-muted">Ingen trupp vald för matchen. Välj spelare under fliken Trupp.</p>
      ) : (
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
          {players.map((p) => {
            const idx = selected.indexOf(p.id);
            const on = idx >= 0;
            const off = disabled.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                disabled={off}
                aria-pressed={on}
                onClick={() => onToggle(p.id)}
                className={`relative flex min-h-11 items-center gap-1.5 rounded-lg border px-2 py-1 text-left text-sm transition disabled:opacity-30 ${
                  on ? 'border-accent bg-accent/15 text-text' : 'border-line bg-surface-2 text-muted hover:text-text'
                }`}
              >
                <span className="tabular font-semibold text-accent">{p.number ?? '·'}</span>
                <span className="truncate">{p.name.split(' ')[0]}</span>
                {order && on && <span className="absolute top-0.5 right-1 text-[10px] text-accent">{idx + 1}</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
