import type { MatchType, PenaltyCode, Position, Strength } from './types';

/** Innebandysäsongen börjar på hösten: aug–dec → "2026/27", jan–jul → "2025/26". */
export function currentSeason(now = new Date()): string {
  const y = now.getFullYear();
  const start = now.getMonth() >= 7 ? y : y - 1;
  return `${start}/${String((start + 1) % 100).padStart(2, '0')}`;
}

export function clockToText(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** "12:34", "1234" eller "12" → sekunder. Returnerar null vid ogiltig tid. */
export function parseClock(text: string, maxMinutes = 20): number | null {
  const t = text.trim();
  let m: number;
  let s: number;
  const colon = /^(\d{1,2})[:.](\d{1,2})$/.exec(t);
  const digits = /^(\d{1,4})$/.exec(t);
  if (colon) {
    m = Number(colon[1]);
    s = Number(colon[2]);
  } else if (digits) {
    const d = digits[1];
    if (d.length <= 2) {
      m = Number(d);
      s = 0;
    } else {
      m = Number(d.slice(0, -2));
      s = Number(d.slice(-2));
    }
  } else return null;
  if (s > 59) return null;
  const total = m * 60 + s;
  if (total > maxMinutes * 60) return null;
  return total;
}

export const periodLabel = (p: number) => (p === 4 ? 'Förl.' : `P${p}`);
export const periodLong = (p: number) => (p === 4 ? 'Förlängning' : `Period ${p}`);

export const MATCH_TYPE_LABEL: Record<MatchType, string> = { serie: 'Serie', cup: 'Cup', traning: 'Träningsmatch' };
export const POSITION_LABEL: Record<Position, string> = { F: 'Forward', C: 'Center', B: 'Back', MV: 'Målvakt' };
export const STRENGTH_LABEL: Record<Strength, string> = {
  EQ: 'Lika styrka',
  PP: 'Powerplay',
  SH: 'Boxplay',
  EN: 'Tom bur',
  PS: 'Straffslag',
};
export const STRENGTH_SHORT: Record<Strength, string> = { EQ: '', PP: 'PP', SH: 'BP', EN: 'TB', PS: 'STR' };
export const PENALTY_LABEL: Record<PenaltyCode, string> = { '2': '2 min', '2+2': '2+2 min', '5': '5 min', '10': '10 min', MS: 'Matchstraff' };

export const PENALTY_REASONS = [
  'Slag',
  'Hakning',
  'Fasthållning',
  'Otillåten tackling',
  'Felaktigt avstånd',
  'Hög klubba',
  'Obstruktion',
  'Felaktigt byte',
  'För många spelare',
  'Fördröjning',
  'Sparkande på klubba',
  'Osportsligt uppträdande',
  'Övrigt',
];

export const pct = (v: number | null, digits = 1) => (v == null ? '–' : `${(v * 100).toFixed(digits).replace('.', ',')} %`);
export const dec = (v: number | null, digits = 2) => (v == null ? '–' : v.toFixed(digits).replace('.', ','));
export const signed = (v: number | null) => (v == null ? '–' : v > 0 ? `+${v}` : String(v));

export function dateText(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString('sv-SE', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function playerLabel(p: { name: string; number?: number } | undefined): string {
  if (!p) return 'Okänd';
  return p.number != null ? `#${p.number} ${p.name}` : p.name;
}
