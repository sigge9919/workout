import { useEffect, useRef, useState } from 'react';
import { useData } from '../db/hooks';
import { exportBackup, importBackup, saveSettings } from '../db/repo';
import { loadDemoData } from '../lib/demo';
import { Button, Card, Field, Input, PageHeader } from '../components/ui';

export function SettingsPage() {
  const { settings, loaded, players, matches } = useData();
  const [teamName, setTeamName] = useState(settings.teamName);
  const [season, setSeason] = useState(settings.season);
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTeamName(settings.teamName);
    setSeason(settings.season);
  }, [settings.teamName, settings.season]);

  if (!loaded) return null;

  const saveTeam = async () => {
    await saveSettings({ teamName: teamName.trim() || 'Mitt lag', season: season.trim() || settings.season });
    setMsg('Sparat.');
  };

  const download = async () => {
    const data = await exportBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lagkoll-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const restore = async (file: File) => {
    if (!confirm('All nuvarande data ersätts med säkerhetskopian. Fortsätta?')) return;
    try {
      await importBackup(JSON.parse(await file.text()));
      setMsg('Säkerhetskopian är återställd.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Kunde inte läsa filen.');
    }
  };

  return (
    <>
      <PageHeader title="Inställningar" />
      <div className="grid max-w-2xl gap-4">
        <Card title="Laget">
          <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
            <Field label="Lagnamn">
              <Input value={teamName} onChange={(e) => setTeamName(e.target.value)} />
            </Field>
            <Field label="Aktuell säsong" hint="Nya matcher får den här säsongen.">
              <Input value={season} onChange={(e) => setSeason(e.target.value)} />
            </Field>
          </div>
          <Button variant="primary" className="mt-3" onClick={saveTeam}>
            Spara
          </Button>
        </Card>

        <Card title="Säkerhetskopia">
          <p className="mb-3 text-sm text-muted">
            All data sparas bara i den här webbläsaren. Ladda ner en säkerhetskopia regelbundet, och använd den för att flytta data till en annan enhet.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={download}>Ladda ner säkerhetskopia</Button>
            <Button onClick={() => fileRef.current?.click()}>Återställ från fil</Button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void restore(f);
                e.target.value = '';
              }}
            />
          </div>
        </Card>

        {players.length === 0 && matches.length === 0 && (
          <Card title="Prova med exempeldata">
            <p className="mb-3 text-sm text-muted">Fyller appen med ett påhittat lag och en halv säsong matcher så att du kan se hur statistiken ser ut.</p>
            <Button
              onClick={async () => {
                await loadDemoData();
                setMsg('Exempeldata är inläst.');
              }}
            >
              Läs in exempeldata
            </Button>
          </Card>
        )}

        {msg && <p className="rounded-xl bg-surface-2 p-3 text-sm">{msg}</p>}
      </div>
    </>
  );
}
