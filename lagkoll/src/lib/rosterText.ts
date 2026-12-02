import type { Position } from './types';

export interface ParsedPlayer {
  name: string;
  number?: number;
  position: Position;
}

const POS: Record<string, Position> = {
  mv: 'MV',
  målvakt: 'MV',
  malvakt: 'MV',
  b: 'B',
  back: 'B',
  f: 'F',
  forward: 'F',
  c: 'C',
  center: 'C',
};

/**
 * Tolkar en inklistrad spelarlista, en spelare per rad:
 * "12 Anna Andersson", "Anna Andersson 12", "#1 Kim Berg MV", "Kim Berg, 1, målvakt".
 */
export function parseRosterText(text: string): ParsedPlayer[] {
  const out: ParsedPlayer[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const tokens = raw
      .replace(/[,;\t]/g, ' ')
      .split(/\s+/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (tokens.length === 0) continue;
    let number: number | undefined;
    let position: Position = 'F';
    const nameParts: string[] = [];
    for (const t of tokens) {
      const num = /^#?(\d{1,3})$/.exec(t);
      const pos = POS[t.toLowerCase().replace(/[()]/g, '')];
      if (num && number === undefined) number = Number(num[1]);
      else if (pos && nameParts.length > 0) position = pos;
      else nameParts.push(t);
    }
    if (nameParts.length === 0) continue;
    out.push({ name: nameParts.join(' '), number, position });
  }
  return out;
}
