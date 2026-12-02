import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { LagkollDB } from './db';
import { blankMatch, deleteMatch, exportBackup, importBackup, removePlayer, saveEvent, saveMatch, savePlayer } from './repo';

describe('repo', () => {
  it('inaktiverar spelare med historik och raderar övriga', async () => {
    const d = new LagkollDB('t1');
    await savePlayer({ id: 'a', name: 'A', position: 'F', active: true, createdAt: 0 }, d);
    await savePlayer({ id: 'b', name: 'B', position: 'F', active: true, createdAt: 0 }, d);
    await saveMatch(blankMatch('2026/27', { id: 'm', squad: ['a'] }), d);
    expect(await removePlayer('a', d)).toBe('inaktiverad');
    expect(await removePlayer('b', d)).toBe('raderad');
    expect((await d.players.get('a'))?.active).toBe(false);
    expect(await d.players.get('b')).toBeUndefined();
  });

  it('raderar matchens händelser med matchen och klarar säkerhetskopia tur och retur', async () => {
    const d = new LagkollDB('t2');
    await saveMatch(blankMatch('2026/27', { id: 'm' }), d);
    await saveEvent({ id: 'e', matchId: 'm', kind: 'goal', team: 'us', strength: 'EQ', period: 1, clock: 1, assistIds: [], onIce: [], createdAt: 0 }, d);
    const backup = await exportBackup(d);
    await deleteMatch('m', d);
    expect(await d.events.count()).toBe(0);
    await importBackup(JSON.parse(JSON.stringify(backup)), d);
    expect(await d.events.count()).toBe(1);
    await expect(importBackup({ foo: 1 }, d)).rejects.toThrow();
  });
});
