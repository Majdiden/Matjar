/**
 * Merchant activation (PBI 12-5): for stores created in the range, how long
 * each took from signup to its first product, first share of the store link
 * and first order, compared between the simple and the full dashboard.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/auth-context';
import {
  analyticsApi,
  type ActivationAnalytics,
  type ActivationMilestone,
  type ActivationStore,
} from '../../lib/api-analytics';
import { PageSpinner, ErrorState } from '../../components/ui/Spinner';
import { AnalyticsShell, MetricErrors, RangeControl, Section, StatTile } from './shared';
import { useAnalytics, useRange } from './hooks';

const MILESTONES: { key: ActivationMilestone; label: string }[] = [
  { key: 'product', label: 'First product' },
  { key: 'share', label: 'First share' },
  { key: 'order', label: 'First order' },
];
const DAY_H = 24;
const WEEK_H = 24 * 7;

/** "3h", "2.5d" — hours from signup, short. */
function formatHours(h: number | null): string {
  if (h == null) return '—';
  if (h < 1) return '<1h';
  if (h < 48) return `${Math.round(h)}h`;
  return `${Math.round((h / 24) * 10) / 10}d`;
}

function median(values: number[]): number | null {
  const v = [...values].sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

interface MilestoneSummary {
  reached: number;
  inDay: number;
  inWeek: number;
  median: number | null;
}

function summarize(rows: ActivationStore[]): { stores: number } & Record<ActivationMilestone, MilestoneSummary> {
  const out = { stores: rows.length } as { stores: number } & Record<ActivationMilestone, MilestoneSummary>;
  for (const { key } of MILESTONES) {
    const hours = rows.map((r) => r.hours[key]).filter((h): h is number => h != null);
    out[key] = {
      reached: hours.length,
      inDay: hours.filter((h) => h <= DAY_H).length,
      inWeek: hours.filter((h) => h <= WEEK_H).length,
      median: median(hours),
    };
  }
  return out;
}

const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : '—');

export default function ActivationAnalyticsPage() {
  const { user } = useAuth();
  const [range, setRange] = useRange();
  const { data, loading, error, reload } = useAnalytics<ActivationAnalytics>(analyticsApi.activation, range);
  // Demo and abandoned signups never log in; leave them out by default.
  const [hideNeverLoggedIn, setHideNeverLoggedIn] = useState(true);

  const rows = useMemo(
    () => (data?.stores ?? []).filter((r) => !hideNeverLoggedIn || r.lastLoginAt),
    [data, hideNeverLoggedIn],
  );
  const groups = useMemo(
    () => [
      { key: 'all', label: 'All stores', s: summarize(rows) },
      { key: 'simple', label: 'Simple dashboard', s: summarize(rows.filter((r) => r.simpleMode)) },
      { key: 'full', label: 'Full dashboard', s: summarize(rows.filter((r) => !r.simpleMode)) },
    ],
    [rows],
  );
  const all = groups[0].s;

  return (
    <AnalyticsShell
      user={user}
      title="Analytics"
      description="Merchant activation: how long new stores take from signup to their first product, first share and first order, on the simple and the full dashboard."
    >
      <RangeControl range={range} onChange={setRange} onRefresh={reload} loading={loading} />
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="h-4 w-4"
          checked={hideNeverLoggedIn}
          onChange={(e) => setHideNeverLoggedIn(e.target.checked)}
        />
        Hide stores that never logged in (demo and abandoned signups)
      </label>
      {loading && !data ? (
        <PageSpinner />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : data ? (
        <div className="space-y-4">
          <MetricErrors errors={data.errors} />
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            <StatTile label="New stores" value={all.stores} hint={`created in range${data.truncated ? ' (newest 500)' : ''}`} />
            {MILESTONES.map((m) => (
              <StatTile
                key={m.key}
                label={m.label}
                value={pct(all[m.key].reached, all.stores)}
                hint={`${all[m.key].reached} ${all[m.key].reached === 1 ? 'store' : 'stores'} · median ${formatHours(all[m.key].median)} after signup`}
              />
            ))}
          </div>

          <Section title="Simple vs full dashboard" hint="share of stores that reached each step">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="py-2 pe-3 font-medium">Step</th>
                    {groups.map((g) => (
                      <th key={g.key} className="py-2 pe-3 font-medium">{g.label} <span className="font-normal">({g.s.stores})</span></th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {MILESTONES.map((m) => (
                    <tr key={m.key} className="border-b last:border-0 align-top">
                      <td className="py-2 pe-3 font-medium">{m.label}</td>
                      {groups.map((g) => {
                        const x = g.s[m.key];
                        return (
                          <td key={g.key} className="py-2 pe-3 tabular-nums">
                            <div>{pct(x.reached, g.s.stores)} reached</div>
                            <div className="text-xs text-muted-foreground">
                              {pct(x.inDay, g.s.stores)} in 24h · {pct(x.inWeek, g.s.stores)} in 7d · median {formatHours(x.median)}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          <Section title="Stores" hint="time after signup">
            {rows.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">No stores created in this range.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[40rem] text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="py-2 pe-3 font-medium">Store</th>
                      <th className="py-2 pe-3 font-medium">Signed up</th>
                      <th className="py-2 pe-3 font-medium">Dashboard</th>
                      {MILESTONES.map((m) => (
                        <th key={m.key} className="py-2 pe-3 font-medium">{m.label}</th>
                      ))}
                      <th className="py-2 pe-3 font-medium">Last login</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.tenantId} className="border-b last:border-0">
                        <td className="py-2 pe-3">
                          <Link to={`/tenants/${r.tenantId}`} className="font-medium hover:underline" dir="auto">{r.name}</Link>
                          {r.slug && <div className="text-xs text-muted-foreground">{r.slug}</div>}
                        </td>
                        <td className="py-2 pe-3 whitespace-nowrap tabular-nums">{new Date(r.createdAt).toLocaleDateString()}</td>
                        <td className="py-2 pe-3">
                          <span className={`rounded-full px-2 py-0.5 text-xs ${r.simpleMode ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'}`}>
                            {r.simpleMode ? 'Simple' : 'Full'}
                          </span>
                        </td>
                        {MILESTONES.map((m) => (
                          <td key={m.key} className="py-2 pe-3 tabular-nums">{formatHours(r.hours[m.key])}</td>
                        ))}
                        <td className="py-2 pe-3 whitespace-nowrap tabular-nums">
                          {r.lastLoginAt ? new Date(r.lastLoginAt).toLocaleDateString() : 'never'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
          <p className="text-[11px] text-muted-foreground">
            "First share" is the first time the merchant shared the store link from the dashboard. Draft orders are not counted.
          </p>
        </div>
      ) : null}
    </AnalyticsShell>
  );
}
