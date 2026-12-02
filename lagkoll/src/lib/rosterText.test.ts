import { describe, expect, it } from 'vitest';
import { parseRosterText } from './rosterText';

describe('parseRosterText', () => {
  it('klarar olika format', () => {
    expect(parseRosterText('12 Anna Andersson\nBo Ek 7\n#1 Kim Berg MV\n\nLo Sten, 22, back\nUtan Nummer')).toEqual([
      { name: 'Anna Andersson', number: 12, position: 'F' },
      { name: 'Bo Ek', number: 7, position: 'F' },
      { name: 'Kim Berg', number: 1, position: 'MV' },
      { name: 'Lo Sten', number: 22, position: 'B' },
      { name: 'Utan Nummer', number: undefined, position: 'F' },
    ]);
  });
});
