/**
 * Simple-mode home (PBI 12): what to do next first, then the merchant's week
 * at a glance and the eight places they go most. Designed phone first:
 *
 *   greeting + store name · "Visit store"
 *   suggestions — a swipeable row, the next card peeking at the edge
 *   sales and orders this week
 *   eight large tiles, two per row
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  BarChart3, ExternalLink, FileText, FolderTree, LayoutGrid, MessageSquare, Package, Palette,
  Share2, ShoppingCart, Tag, Truck, Users, Wallet, X,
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
import type { MyStoresResponse } from '../../types';

const CACHE_PREFIX = 'matjar.simpleHome.v2:';
const DAY_MS = 86_400_000;

interface HomeData {
  storeName: string;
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
  storeName: '', salesWeek: 0, salesLastWeek: 0, ordersWeek: 0, pending: 0,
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
      api.auth.myStores(),
    ]).then(([sales, stats, products, customers, domain, stores]) => {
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
        if (stores.status === 'fulfilled') {
          const current = (stores.value as MyStoresResponse)?.responseObject?.stores?.find((s) => s.current);
          if (current?.name) next.storeName = current.name;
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

const SUGGESTION_ICONS: Record<FirstSaleStepKey | ExtraToolKey, React.ElementType> = {
  product: Package,
  brand: Palette,
  policies: FileText,
  share: Share2,
  categories: FolderTree,
  discounts: Tag,
  customers: Users,
  reviews: MessageSquare,
  staff: Users,
  domains: ExternalLink,
  collections: LayoutGrid,
  gift_cards: Tag,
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

  const progress = guide.active ? guide.progress : null;
  const setupSteps = useMemo(
    () => (progress ? progress.steps.filter((k) => !progress.done[k]) : []),
    [progress],
  );
  const suggestions = useMemo(
    () =>
      homeSuggestions(
        {
          productCount: data.productCount,
          orderCount: data.orderCount,
          customerCount: data.customerCount,
          setupSteps,
        },
        simple.prefs,
      ),
    [data.productCount, data.orderCount, data.customerCount, setupSteps, simple.prefs],
  );
  const setupMode = suggestions.some((s) => s.kind === 'setup');

  // Which card of the swipeable row is in view (for "1 of 3" and the dots).
  const rowRef = useRef<HTMLUListElement>(null);
  const [current, setCurrent] = useState(0);
  const onRowScroll = () => {
    const el = rowRef.current;
    const first = el?.firstElementChild as HTMLElement | null;
    if (!el || !first) return;
    const step = first.offsetWidth + 8;
    setCurrent(Math.max(0, Math.min(suggestions.length - 1, Math.round(Math.abs(el.scrollLeft) / step))));
  };
  useEffect(() => {
    setCurrent((c) => Math.min(c, Math.max(0, suggestions.length - 1)));
  }, [suggestions.length]);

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

  const renderSuggestion = (s: Suggestion, i: number) => {
    const base = s.kind === 'setup' ? `suggestions.setup.${s.target}` : `suggestions.tool.${s.target}`;
    const lead = i === 0;
    const Icon = SUGGESTION_ICONS[s.target] ?? LayoutGrid;
    const actionClass = cn('h-10 self-start px-4 font-semibold', lead && 'bg-background text-primary hover:bg-background/90');
    const action =
      s.kind === 'setup' && s.target === 'share' ? (
        <ShareButton
          url={storeUrl}
          message={t('onboarding:checklist.step.share.message')}
          onShared={guide.recordShared}
          size="sm"
          variant={lead ? 'default' : 'secondary'}
          className={actionClass}
        >
          {t(`${base}.action`)}
        </ShareButton>
      ) : (
        <Button
          size="sm"
          variant={lead ? 'default' : 'secondary'}
          className={actionClass}
          onClick={() => (s.kind === 'setup' ? openSetup(s.target as FirstSaleStepKey) : openTool(s.target as ExtraToolKey))}
        >
          {t(`${base}.action`)}
        </Button>
      );
    return (
      <li
        key={s.key}
        className={cn(
          'relative flex w-[85%] shrink-0 snap-start flex-col gap-2.5 rounded-2xl p-3.5 shadow-sm sm:w-[18rem]',
          lead ? 'bg-primary text-primary-foreground' : 'border bg-card',
        )}
        aria-roledescription={t('suggestions.card')}
        aria-label={t('suggestions.counter', { n: i + 1, total: suggestions.length })}
      >
        <div className="flex items-center gap-2.5 pe-8">
          <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', lead ? 'bg-primary-foreground/15' : 'bg-primary/10 text-primary')}>
            <Icon className="h-5 w-5" aria-hidden />
          </span>
          <p className="text-[15px] font-semibold leading-snug">{t(`${base}.title`)}</p>
        </div>
        <p className={cn('text-xs leading-relaxed', lead ? 'text-primary-foreground/80' : 'text-muted-foreground')}>{t(`${base}.desc`)}</p>
        {action}
        {s.kind === 'tool' && simple.canEdit && (
          <button
            type="button"
            className={cn(
              'absolute end-1.5 top-1.5 flex h-9 w-9 items-center justify-center rounded-full',
              lead ? 'text-primary-foreground/70 hover:bg-primary-foreground/10' : 'text-muted-foreground hover:bg-accent',
            )}
            onClick={() => simple.dismiss(s.key)}
            aria-label={t('suggestions.hide_label')}
            title={t('suggestions.hide')}
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </li>
    );
  };

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      {/* Greeting and store name on the start side; "Visit store" in the far corner. */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-bold leading-tight">{greeting}</h1>
          {data.storeName && (
            <p className="truncate text-sm text-muted-foreground" dir="auto">{data.storeName}</p>
          )}
        </div>
        {storeUrl && (
          <Button asChild variant="outline" size="sm" className="h-10 shrink-0 gap-1.5 border-primary/40 font-semibold text-primary">
            <a href={storeUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4" aria-hidden />
              {t('home.visit_store')}
            </a>
          </Button>
        )}
      </div>

      {/* Suggestions first: a swipeable row, the next card peeking at the edge. */}
      {suggestions.length > 0 && (
        <section aria-labelledby="simple-suggestions" aria-roledescription={t('suggestions.carousel')} className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="simple-suggestions" className="text-sm font-semibold">
              {setupMode ? t('suggestions.next_step') : t('suggestions.title')}
            </h2>
            {suggestions.length > 1 && (
              <span className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
                {t('suggestions.counter', { n: current + 1, total: suggestions.length })}
              </span>
            )}
          </div>
          <ul
            ref={rowRef}
            onScroll={onRowScroll}
            className="-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto scroll-px-4 px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {suggestions.map(renderSuggestion)}
          </ul>
          {suggestions.length > 1 && (
            <div className="flex justify-center gap-1.5" aria-hidden>
              {suggestions.map((s, i) => (
                <span key={s.key} className={cn('h-1.5 rounded-full transition-all', i === current ? 'w-4 bg-primary' : 'w-1.5 bg-muted-foreground/30')} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* This week: sales and orders. */}
      <div className="grid grid-cols-2 gap-2">
        <Link
          to={can('analytics.read') ? '/dashboard/analytics' : '/dashboard'}
          className="flex min-h-[5.5rem] flex-col gap-1 rounded-2xl border bg-card p-3 shadow-sm"
        >
          <span className="text-xs text-muted-foreground">{t('home.sales_title')}</span>
          {data.salesWeek > 0 ? (
            <>
              <span className="text-lg font-bold tabular-nums leading-tight">{money(data.salesWeek)}</span>
              {delta !== null && (
                <span className="text-xs text-muted-foreground tabular-nums" dir="auto">
                  {t('home.vs_last_week', { delta: `${delta > 0 ? '+' : ''}${delta}%` })}
                </span>
              )}
            </>
          ) : (
            <>
              <span className="text-base font-bold leading-tight">{t('home.no_sales')}</span>
              <span className="text-xs text-muted-foreground">{t('home.no_sales_hint')}</span>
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
    </div>
  );
};

export default SimpleHome;
