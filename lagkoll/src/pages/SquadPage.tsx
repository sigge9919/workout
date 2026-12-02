import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../db/hooks';
import { newId, removePlayer, savePlayer } from '../db/repo';
import { POSITION_LABEL } from '../lib/format';
import { parseRosterText } from '../lib/rosterText';
import type { Player, Position } from '../lib/types';
import { Button, Card, Empty, Field, Input, PageHeader, Segmented, Sheet } from '../components/ui';

const POSITIONS: Position[] = ['MV', 'B', 'C', 'F'];
const PLURAL: Record<Position, string> = { MV: 'Målvakter', B: 'Backar', C: 'Centrar', F: 'Forwards' };

export function SquadPage() {
  const { players, loaded } = useData();
  const [editing, setEditing] = useState<Player | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [showInactive, setShowInactive] = useState(false);

  const visible = players.filter((p) => showInactive || p.active);
  const inactiveCount = players.filter((p) => !p.active).length;

  const startNew = () => setEditing({ id: newId(), name: '', position: 'F', active: true, createdAt: Date.now() });

  return (
    <>
      <PageHeader
        title="Trupp"
        subtitle={`${players.filter((p) => p.active).length} aktiva spelare`}
        action={
          <div className="flex gap-2">
            <Button onClick={() => setImportOpen(true)}>Klistra in lista</Button>
            <Button variant="primary" onClick={startNew}>
              + Ny spelare
            </Button>
          </div>
        }
      />

      {loaded && players.length === 0 ? (
        <Empty action={<Button variant="primary" onClick={() => setImportOpen(true)}>Lägg till truppen</Button>}>
          Inga spelare än. Klistra in hela truppen på en gång eller lägg till en i taget.
        </Empty>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {POSITIONS.map((pos) => {
            const list = visible.filter((p) => p.position === pos);
            if (list.length === 0) return null;
            return (
              <Card key={pos} title={`${PLURAL[pos]} (${list.length})`}>
                <ul className="divide-y divide-line">
                  {list.map((p) => (
                    <li key={p.id} className="flex items-center gap-3 py-2">
                      <span className="tabular w-10 text-right font-semibold text-accent">{p.number ?? '–'}</span>
                      <Link to={`/spelare/${p.id}`} className={`flex-1 hover:underline ${p.active ? '' : 'text-muted line-through'}`}>
                        {p.name}
                      </Link>
                      <Button size="sm" variant="ghost" onClick={() => setEditing(p)}>
                        Ändra
                      </Button>
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}
        </div>
      )}

      {inactiveCount > 0 && (
        <button type="button" className="mt-4 text-sm text-muted underline" onClick={() => setShowInactive(!showInactive)}>
          {showInactive ? 'Dölj' : 'Visa'} inaktiva spelare ({inactiveCount})
        </button>
      )}

      {editing && <PlayerSheet player={editing} isNew={!players.some((p) => p.id === editing.id)} onClose={() => setEditing(null)} />}
      <ImportSheet open={importOpen} onClose={() => setImportOpen(false)} existing={players} />
    </>
  );
}

function PlayerSheet({ player, isNew, onClose }: { player: Player; isNew: boolean; onClose: () => void }) {
  const [p, setP] = useState(player);
  const [msg, setMsg] = useState('');

  const save = async () => {
    if (!p.name.trim()) return;
    await savePlayer({ ...p, name: p.name.trim() });
    onClose();
  };
  const remove = async () => {
    const r = await removePlayer(p.id);
    if (r === 'inaktiverad') setMsg('Spelaren har matcher i statistiken och har därför inaktiverats i stället för att raderas.');
    else onClose();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={isNew ? 'Ny spelare' : 'Ändra spelare'}
      footer={
        <>
          {!isNew && (
            <Button variant="danger" onClick={remove}>
              Ta bort
            </Button>
          )}
          <div className="flex-1" />
          <Button onClick={onClose}>Avbryt</Button>
          <Button variant="primary" onClick={save} disabled={!p.name.trim()}>
            Spara
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <div className="grid grid-cols-[6rem_1fr] gap-3">
          <Field label="Nummer">
            <Input
              inputMode="numeric"
              value={p.number ?? ''}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, '').slice(0, 3);
                setP({ ...p, number: v === '' ? undefined : Number(v) });
              }}
            />
          </Field>
          <Field label="Namn">
            <Input autoFocus value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && save()} />
          </Field>
        </div>
        <Field label="Position">
          <Segmented options={POSITIONS.map((x) => ({ value: x, label: POSITION_LABEL[x] }))} value={p.position} onChange={(position) => setP({ ...p, position })} />
        </Field>
        {!isNew && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={p.active} onChange={(e) => setP({ ...p, active: e.target.checked })} />
            Aktiv i truppen
          </label>
        )}
        {msg && <p className="rounded-xl bg-surface-2 p-3 text-sm text-muted">{msg}</p>}
      </div>
    </Sheet>
  );
}

function ImportSheet({ open, onClose, existing }: { open: boolean; onClose: () => void; existing: Player[] }) {
  const [text, setText] = useState('');
  const parsed = parseRosterText(text);
  const known = new Set(existing.map((p) => p.name.toLowerCase()));
  const fresh = parsed.filter((p) => !known.has(p.name.toLowerCase()));

  const save = async () => {
    const now = Date.now();
    for (const [i, p] of fresh.entries()) {
      await savePlayer({ id: newId(), name: p.name, number: p.number, position: p.position, active: true, createdAt: now + i });
    }
    setText('');
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Klistra in spelarlista"
      footer={
        <>
          <div className="flex-1 self-center text-sm text-muted">
            {fresh.length} nya{parsed.length > fresh.length ? `, ${parsed.length - fresh.length} finns redan` : ''}
          </div>
          <Button onClick={onClose}>Avbryt</Button>
          <Button variant="primary" disabled={fresh.length === 0} onClick={save}>
            Lägg till
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-muted">En spelare per rad, med nummer och gärna position (MV, back, center, forward). Exempel: «12 Anna Andersson» eller «Kim Berg 1 MV».</p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={8}
        className="w-full rounded-xl border border-line bg-surface-2 p-3 font-mono text-sm focus:border-accent focus:outline-none"
        placeholder={'1 Kim Berg MV\n4 Lo Sten back\n12 Anna Andersson'}
      />
      {parsed.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm">
          {parsed.map((p, i) => (
            <li key={i} className={known.has(p.name.toLowerCase()) ? 'text-muted line-through' : ''}>
              <span className="tabular inline-block w-8 text-accent">{p.number ?? '–'}</span>
              {p.name} <span className="text-muted">· {POSITION_LABEL[p.position]}</span>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
