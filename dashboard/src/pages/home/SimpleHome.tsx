/**
 * Simple-mode home (PBI 12): the merchant's week at a glance and the eight
 * places they go most, then suggestions. Designed phone first: on a phone the
 * sales and orders cards and all eight tiles fit on the first screen, and the
 * first suggestion peeks above the bottom bar so it is clear there is more.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  BarChart3, ExternalLink, LayoutGrid, Package, Palette, Share2, ShoppingCart, Truck, Wallet, X,
} from 'lucide-react';
import { Button } from '../../components/ui/button';
import { ShareButton } from '../../components/ShareButton';
import { storefrontUrl } from '../../components/LiveStoreBanner';
import { api } from '../../lib/api-client';
import { cn } from '../../lib/utils';
import { getTenantCurrency, getTenantLocale } from '../../lib/format';
import { useAuth } from '../../contexts/auth-context';
import { useFeatures } from '../../contexts/features-context';
import { useSetupGuide } from '../../contexts/setup-guide-context';
import { useSimpleMode } from '../../contexts/simple-mode-context';
import { useNewProductRoute } from '../../hooks/useNewProductRoute';
import { readJson, useStoreKey, writeJson } from '../../hooks/useStoreProfile';
import { FIRST_SALE_STEP_ROUTES, type FirstSaleStepKey } from '../../lib/onboarding';
import {
  EXTRA_TOOLS, EXTRA_TOOLS_ROUTE, HOME_TILES, homeSuggestions,
  type ExtraToolKey, type HomeTileKey, type Suggestion,
} from '../../lib/simpleMode';

const CACHE_PREFIX = 'matjar.simpleHome.v1:';
const DAY_MS = 86_400_000;

interface HomeData {
  salesWeek: number;
  salesLastWeek: number;
  ordersWeek: number;
  pending: number;
  productCount: number;
  orderCount: number;
  customerCount: number;
  storeUrl: string;
}

const EMPTY: HomeData = {
  salesWeek: 0, salesLastWeek: 0, ordersWeek: 0, pending: 0,
  productCount: 0, orderCount: 0, customerCount: 0, storeUrl: '',
};

interface SalesPoint { date: string; revenue: number; orders: number }
type Envelope<T> = { data?: T; responseObject?: T };
const unwrap = <T,>(r: unknown): T | undefined => {
  const e = r as Envelope<T> | undefined;
  return e?.data ?? e?.responseObject;
};
const total = (r: PromiseSettledResult<unknown>): number | null =>
  r.status === 'fulfilled'
    ? Number((r.value as { responseObject?: { pagination?: { total?: number } } })?.responseObject?.pagination?.total || 0)
    : null;

/** Loads the home numbers; the last result is cached per store so home shows at once, also offline. */
function useHomeData(): HomeData {
  const storeKey = useStoreKey();
  const cacheKey = CACHE_PREFIX + storeKey;
  const [data, setData] = useState<HomeData>(() => readJson<HomeData>(cacheKey) ?? EMPTY);

  useEffect(() => {
    let alive = true;
    const now = Date.now();
    const start = new Date(now - 13 * DAY_MS);
    start.setUTCHours(0, 0, 0, 0);
    const weekStart = new Date(now - 6 * DAY_MS).toISOString().slice(0, 10);
    Promise.allSettled([
      api.analytics.getSalesOverTime(start.toISOString(), new Date(now).toISOString()),
      api.orders.getStats(),
      api.products.getAll({ page: 1, limit: 1 }),
      api.customers.getAll({ page: 1, limit: 1 }),
      api.domains.getInfo(),
    ]).then(([sales, stats, products, customers, domain]) => {
      if (!alive) return;
      setData((prev) => {
        const next = { ...prev };
        if (sales.status === 'fulfilled') {
          const rows = unwrap<{ salesData?: SalesPoint[] }>(sales.value)?.salesData ?? [];
          next.salesWeek = 0;
          next.salesLastWeek = 0;
          next.ordersWeek = 0;
          for (const r of rows) {
            if (r.date >= weekStart) {
              next.salesWeek += Number(r.revenue) || 0;
              next.ordersWeek += Number(r.orders) || 0;
            } else {
              next.salesLastWeek += Number(r.revenue) || 0;
            }
          }
        }
        if (stats.status === 'fulfilled') {
          const s = (stats.value as { responseObject?: { pending?: number; totalOrders?: number } })?.responseObject;
          next.pending = Number(s?.pending) || 0;
          next.orderCount = Number(s?.totalOrders) || 0;
        }
        next.productCount = total(products) ?? prev.productCount;
        next.customerCount = total(customers) ?? prev.customerCount;
        if (domain.status === 'fulfilled') {
          const info = unwrap<{ activeDomain?: string; data?: { activeDomain?: string } }>(domain.value);
          const host = info?.activeDomain || info?.data?.activeDomain;
          if (host) next.storeUrl = storefrontUrl(host);
        }
        writeJson(cacheKey, next);
        return next;
      });
    });
    return () => {
      alive = false;
    };
  }, [cacheKey]);

  return data;
}

const TILE_ICONS: Record<HomeTileKey, React.ElementType> = {
  orders: ShoppingCart,
  products: Package,
  delivery: Truck,
  payments: Wallet,
  analytics: BarChart3,
  look: Palette,
  share: Share2,
  tools: LayoutGrid,
};

const tileClass =
  'relative flex h-[5.5rem] w-full flex-col justify-between rounded-2xl border bg-card p-3 text-start shadow-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99]';

const TileFace: React.FC<{ tile: HomeTileKey; label: string; badge?: number }> = ({ tile, label, badge }) => {
  const Icon = TILE_ICONS[tile];
  return (
    <>
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span className="text-[15px] font-semibold leading-tight">{label}</span>
      {badge ? (
        <span className="absolute end-3 top-3 flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground tabular-nums">
          {badge > 99 ? '99+' : badge}
        </span>
      ) : null}
    </>
  );
};

export const SimpleHome: React.FC = () => {
  const { t } = useTranslation(['simple', 'onboarding']);
  const { can } = useAuth();
  const { hasFeature } = useFeatures();
  const navigate = useNavigate();
  const guide = useSetupGuide();
  const simple = useSimpleMode();
  const newProductRoute = useNewProductRoute();
  const data = useHomeData();
  const storeUrl = data.storeUrl || guide.storeUrl;
  const myStore = hasFeature('design.simpleMode');

  const money = (n: number) =>
    new Intl.NumberFormat(getTenantLocale(), {
      style: 'currency',
      currency: getTenantCurrency(),
      maximumFractionDigits: 0,
    }).format(n);

  const delta = data.salesLastWeek > 0
    ? Math.round(((data.salesWeek - data.salesLastWeek) / data.salesLastWeek) * 100)
    : null;

  const tileHref: Record<Exclude<HomeTileKey, 'share'>, string> = {
    orders: '/dashboard/orders',
    products: '/dashboard/products',
    delivery: '/dashboard/settings?tab=shipping',
    payments: hasFeature('payments.methods')
      ? '/dashboard/payments/methods'
      : myStore ? '/dashboard/store/policies' : '/dashboard/settings?tab=policies',
    analytics: '/dashboard/analytics',
    look: myStore ? '/dashboard/store' : '/dashboard/themes',
    tools: EXTRA_TOOLS_ROUTE,
  };
  const tileAllowed: Record<HomeTileKey, boolean> = {
    orders: can('orders.read'),
    products: can('products.read'),
    delivery: can('settings.read', 'settings.write'),
    payments: can('settings.read', 'settings.write'),
    analytics: can('analytics.read'),
    look: can('settings.write', 'themes.read', 'themes.write'),
    share: Boolean(storeUrl),
    tools: true,
  };
  const tiles = HOME_TILES.filter((k) => tileAllowed[k]);

  const suggestions = useMemo(
    () =>
      homeSuggestions(
        {
          productCount: data.productCount,
          orderCount: data.orderCount,
          customerCount: data.customerCount,
          setupStep: guide.active ? guide.progress?.current ?? null : null,
        },
        simple.prefs,
      ),
    [data.productCount, data.orderCount, data.customerCount, guide.active, guide.progress, simple.prefs],
  );

  const openSetup = (step: FirstSaleStepKey) => {
    navigate(step === 'product' ? newProductRoute : FIRST_SALE_STEP_ROUTES[step] ?? '/dashboard');
  };
  const openTool = (key: ExtraToolKey) => {
    const tool = EXTRA_TOOLS.find((x) => x.key === key);
    if (!tool) return;
    if (simple.canEdit) simple.setTool(key, true);
    navigate(tool.href);
  };

  const hour = new Date().getHours();
  const greeting = hour < 12 ? t('home.greeting_morning') : t('home.greeting_evening');

  const renderSuggestion = (s: Suggestion) => {
    const base = s.kind === 'setup' ? `suggestions.setup.${s.target}` : `suggestions.tool.${s.target}`;
    const action =
      s.kind === 'setup' && s.target === 'share' ? (
        <ShareButton
          url={storeUrl}
          message={t('onboarding:checklist.step.share.message')}
          onShared={guide.recordShared}
          size="sm"
          className="h-10 shrink-0"
        >
          {t(`${base}.action`)}
        </ShareButton>
      ) : (
        <Button
          size="sm"
          variant={s.kind === 'setup' ? 'default' : 'outline'}
          className="h-10 shrink-0"
          onClick={() => (s.kind === 'setup' ? openSetup(s.target as FirstSaleStepKey) : openTool(s.target as ExtraToolKey))}
        >
          {t(`${base}.action`)}
        </Button>
      );
    return (
      <li key={s.key} className="flex items-center gap-3 rounded-2xl border bg-card p-3 shadow-sm">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-snug">{t(`${base}.title`)}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{t(`${base}.desc`)}</p>
        </div>
        {action}
        {s.kind === 'tool' && simple.canEdit && (
          <Button
            variant="ghost"
            size="icon"
            className="h-10 w-10 shrink-0 text-muted-foreground"
            onClick={() => simple.dismiss(s.key)}
            aria-label={t('suggestions.hide_label')}
            title={t('suggestions.hide')}
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </li>
    );
  };

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      {/* Greeting on the start side; "Visit store" in the far corner. */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-lg font-bold">{greeting}</h1>
        {storeUrl && (
          <Button asChild variant="outline" size="sm" className="h-10 shrink-0 gap-1.5 border-primary/40 font-semibold text-primary">
            <a href={storeUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4" aria-hidden />
              {t('home.visit_store')}
            </a>
          </Button>
        )}
      </div>

      {/* This week: sales and orders. */}
      <div className="grid grid-cols-2 gap-2">
        <Link
          to={can('analytics.read') ? '/dashboard/analytics' : '/dashboard'}
          className="flex min-h-[5.5rem] flex-col gap-1 rounded-2xl bg-primary p-3 text-primary-foreground shadow-sm"
        >
          <span className="text-xs opacity-80">{t('home.sales_title')}</span>
          {data.salesWeek > 0 ? (
            <>
              <span className="text-lg font-bold tabular-nums leading-tight">{money(data.salesWeek)}</span>
              {delta !== null && (
                <span className="text-xs opacity-80 tabular-nums" dir="auto">
                  {t('home.vs_last_week', { delta: `${delta > 0 ? '+' : ''}${delta}%` })}
                </span>
              )}
            </>
          ) : (
            <>
              <span className="text-base font-bold leading-tight">{t('home.no_sales')}</span>
              <span className="text-xs opacity-80">{t('home.no_sales_hint')}</span>
            </>
          )}
        </Link>
        <Link to="/dashboard/orders" className="flex min-h-[5.5rem] flex-col gap-1 rounded-2xl border bg-card p-3 shadow-sm">
          <span className="text-xs text-muted-foreground">{t('home.orders_title')}</span>
          {data.ordersWeek > 0 || data.pending > 0 ? (
            <span className="text-lg font-bold tabular-nums leading-tight">{data.ordersWeek}</span>
          ) : (
            <span className="text-base font-bold leading-tight">{t('home.no_orders')}</span>
          )}
          {data.pending > 0 ? (
            <span className="self-start rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-100">
              {t('home.waiting', { n: data.pending })}
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">{t('home.all_handled')}</span>
          )}
        </Link>
      </div>

      {/* Eight large tiles, two per row. */}
      <nav aria-label={t('tiles.tools')}>
        <ul className="grid grid-cols-2 gap-2">
          {tiles.map((key) => (
            <li key={key}>
              {key === 'share' ? (
                <ShareButton
                  url={storeUrl}
                  message={t('onboarding:checklist.step.share.message')}
                  onShared={guide.recordShared}
                  variant="ghost"
                  className={cn(tileClass, 'h-[5.5rem] items-start whitespace-normal font-normal')}
                >
                  <TileFace tile="share" label={t('tiles.share')} />
                </ShareButton>
              ) : (
                <Link to={tileHref[key]} className={tileClass}>
                  <TileFace tile={key} label={t(`tiles.${key}`)} badge={key === 'orders' ? data.pending : undefined} />
                </Link>
              )}
            </li>
          ))}
        </ul>
      </nav>

      {suggestions.length > 0 && (
        <section aria-labelledby="simple-suggestions" className="space-y-2 pt-1">
          <h2 id="simple-suggestions" className="text-sm font-semibold">{t('suggestions.title')}</h2>
          <ul className="space-y-2">{suggestions.map(renderSuggestion)}</ul>
        </section>
      )}
    </div>
  );
};

export default SimpleHome;
