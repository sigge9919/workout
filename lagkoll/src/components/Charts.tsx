import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

// Validerade mot mörk yta #111a2b (ljushetsband, färgblindhet, kontrast).
export const US = '#c98a1e';
export const THEM = '#6d87c9';
const GRID = '#26334d';
const MUTED = '#8c99b0';

const tooltipStyle = {
  contentStyle: { background: '#18233a', border: '1px solid #26334d', borderRadius: 12, color: '#e8edf5' },
  labelStyle: { color: '#e8edf5', fontWeight: 600 },
  itemStyle: { color: '#e8edf5' },
  cursor: { fill: 'rgba(255,255,255,0.04)' },
};

export interface PairDatum {
  label: string;
  /** Visas i tooltip som rubrik. */
  title?: string;
  us: number;
  them: number;
}

/** Två serier (vi/de) sida vid sida per kategori. */
export function PairBarChart({ data, usLabel, themLabel, height = 240 }: { data: PairDatum[]; usLabel: string; themLabel: string; height?: number }) {
  return (
    <div style={{ height }} role="img" aria-label={`${usLabel} och ${themLabel}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} barGap={2} margin={{ top: 8, right: 4, bottom: 0, left: -24 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tick={{ fill: MUTED, fontSize: 12 }} axisLine={{ stroke: GRID }} tickLine={false} interval="preserveStartEnd" />
          <YAxis allowDecimals={false} tick={{ fill: MUTED, fontSize: 12 }} axisLine={false} tickLine={false} />
          <Tooltip {...tooltipStyle} labelFormatter={(_, p) => (p?.[0]?.payload as PairDatum | undefined)?.title ?? (p?.[0]?.payload as PairDatum | undefined)?.label ?? ''} />
          <Legend wrapperStyle={{ color: MUTED, fontSize: 12 }} iconType="square" />
          <Bar dataKey="us" name={usLabel} fill={US} radius={[4, 4, 0, 0]} maxBarSize={22} />
          <Bar dataKey="them" name={themLabel} fill={THEM} radius={[4, 4, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** En serie, t.ex. poäng per match för en spelare. */
export function SingleBarChart({ data, name, height = 200 }: { data: { label: string; title?: string; value: number }[]; name: string; height?: number }) {
  return (
    <div style={{ height }} role="img" aria-label={name}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -24 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tick={{ fill: MUTED, fontSize: 12 }} axisLine={{ stroke: GRID }} tickLine={false} interval="preserveStartEnd" />
          <YAxis allowDecimals={false} tick={{ fill: MUTED, fontSize: 12 }} axisLine={false} tickLine={false} />
          <Tooltip {...tooltipStyle} labelFormatter={(_, p) => (p?.[0]?.payload as { title?: string; label: string } | undefined)?.title ?? ''} />
          <Bar dataKey="value" name={name} fill={US} radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
