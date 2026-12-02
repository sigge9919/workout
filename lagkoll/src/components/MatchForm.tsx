import { useState } from 'react';
import type { Match, MatchType } from '../lib/types';
import { MATCH_TYPE_LABEL } from '../lib/format';
import { Button, Field, Input, Segmented, Sheet } from './ui';

export function MatchFormSheet({
  initial,
  title,
  onSave,
  onClose,
  onDelete,
}: {
  initial: Match;
  title: string;
  onSave: (m: Match) => void | Promise<void>;
  onClose: () => void;
  onDelete?: () => void;
}) {
  const [m, setM] = useState(initial);
  const valid = m.opponent.trim() !== '' && /^\d{4}-\d{2}-\d{2}$/.test(m.date);
  const save = () => valid && onSave({ ...m, opponent: m.opponent.trim() });

  return (
    <Sheet
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          {onDelete && (
            <Button variant="danger" onClick={onDelete}>
              Radera match
            </Button>
          )}
          <div className="flex-1" />
          <Button onClick={onClose}>Avbryt</Button>
          <Button variant="primary" disabled={!valid} onClick={save}>
            Spara
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <Field label="Motståndare">
          <Input autoFocus value={m.opponent} placeholder="t.ex. Hammarby IBF" onChange={(e) => setM({ ...m, opponent: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Datum">
            <Input type="date" value={m.date} onChange={(e) => setM({ ...m, date: e.target.value })} />
          </Field>
          <Field label="Tid">
            <Input type="time" value={m.time ?? ''} onChange={(e) => setM({ ...m, time: e.target.value || undefined })} />
          </Field>
        </div>
        <Field label="Hemma eller borta">
          <Segmented
            options={[
              { value: 'hemma', label: 'Hemma' },
              { value: 'borta', label: 'Borta' },
            ]}
            value={m.home ? 'hemma' : 'borta'}
            onChange={(v) => setM({ ...m, home: v === 'hemma' })}
          />
        </Field>
        <Field label="Matchtyp">
          <Segmented
            options={(Object.keys(MATCH_TYPE_LABEL) as MatchType[]).map((t) => ({ value: t, label: MATCH_TYPE_LABEL[t] }))}
            value={m.type}
            onChange={(type) => setM({ ...m, type })}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Arena">
            <Input value={m.venue ?? ''} onChange={(e) => setM({ ...m, venue: e.target.value || undefined })} />
          </Field>
          <Field label="Säsong">
            <Input value={m.season} onChange={(e) => setM({ ...m, season: e.target.value })} />
          </Field>
        </div>
      </div>
    </Sheet>
  );
}
