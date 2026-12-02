import { BrowserRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { useData } from './db/hooks';
import { OverviewPage } from './pages/OverviewPage';
import { MatchesPage } from './pages/MatchesPage';
import { MatchPage } from './pages/MatchPage';
import { SquadPage } from './pages/SquadPage';
import { StatsPage } from './pages/StatsPage';
import { PlayerPage } from './pages/PlayerPage';
import { SettingsPage } from './pages/SettingsPage';

const NAV = [
  { to: '/', label: 'Översikt', icon: '◎', end: true },
  { to: '/matcher', label: 'Matcher', icon: '▤' },
  { to: '/statistik', label: 'Statistik', icon: '▥' },
  { to: '/trupp', label: 'Trupp', icon: '☰' },
  { to: '/installningar', label: 'Inställningar', icon: '⚙' },
];

export function App() {
  const { settings } = useData();
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <div className="min-h-dvh md:flex">
        <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-line bg-surface px-3 py-5 md:flex">
          <div className="mb-6 px-3">
            <div className="text-lg font-bold">
              <span className="text-accent">●</span> Lagkoll
            </div>
            <div className="truncate text-sm text-muted">{settings.teamName}</div>
          </div>
          <nav className="flex flex-col gap-1">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2 transition ${isActive ? 'bg-accent/15 text-accent' : 'text-muted hover:bg-surface-2 hover:text-text'}`
                }
              >
                <span className="w-5 text-center">{n.icon}</span>
                {n.label}
              </NavLink>
            ))}
          </nav>
        </aside>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-28 sm:px-6 md:pb-10">
          <Routes>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/matcher" element={<MatchesPage />} />
            <Route path="/matcher/:id" element={<MatchPage />} />
            <Route path="/statistik" element={<StatsPage />} />
            <Route path="/spelare/:id" element={<PlayerPage />} />
            <Route path="/trupp" element={<SquadPage />} />
            <Route path="/installningar" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>

        <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-surface/95 backdrop-blur md:hidden">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) => `flex flex-col items-center gap-0.5 pt-2 pb-1 text-[11px] ${isActive ? 'text-accent' : 'text-muted'}`}
            >
              <span className="text-lg leading-none">{n.icon}</span>
              {n.label === 'Inställningar' ? 'Mer' : n.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </BrowserRouter>
  );
}
