import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LayoutDashboard, ShoppingCart, Package, Menu, Plus, ClipboardList, PackagePlus } from 'lucide-react';
import { cn } from '../../lib/utils';
import { guideAttrs, guideMenuAttrs } from '../../lib/guideTip';
import { useAuth } from '../../contexts/auth-context';
import { useFeatures } from '../../contexts/features-context';
import { useNewProductRoute } from '../../hooks/useNewProductRoute';
import { useSimpleMode } from '../../contexts/simple-mode-context';
import type { FeatureKey } from '../../lib/features';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';

interface BottomNavProps {
  /** Opens the full-nav Sheet (the "More" destination). */
  onMore: () => void;
  /** Pending-orders count — surfaced as a badge on the Orders tab. */
  pendingOrders?: number;
}

interface Dest {
  key: 'home' | 'orders' | 'products';
  href: string;
  icon: React.ElementType;
  permission?: string | string[];
  // Platform feature gate: the tab shows only when the flag is on.
  feature?: FeatureKey;
  badge?: boolean;
}

// Home and Orders sit before the centre quick-action button; Products and the
// More sheet trigger after it. Two tabs a side keeps the bar balanced around
// the raised button; everything else (including "My store") is under More.
const LEFT_DESTS: Dest[] = [
  { key: 'home', href: '/dashboard', icon: LayoutDashboard, permission: 'dashboard.read' },
  { key: 'orders', href: '/dashboard/orders', icon: ShoppingCart, permission: 'orders.read', badge: true },
];
const RIGHT_DESTS: Dest[] = [
  { key: 'products', href: '/dashboard/products', icon: Package, permission: 'products.read' },
];

/**
 * Thumb-reachable bottom navigation for phones (below lg — the desktop
 * sidebar takes over at lg+). Sudan is ~90% mobile-only, so the most-used
 * destinations plus a raised centre quick-action (create order / product)
 * and a "More" sheet trigger sit here with large (>=56px) tap targets and a
 * safe-area inset for notched/gesture-bar phones. Mirrors in RTL.
 */
export const BottomNav: React.FC<BottomNavProps> = ({ onMore, pendingOrders = 0 }) => {
  const { t } = useTranslation('nav');
  const { can } = useAuth();
  const { hasFeature } = useFeatures();
  const navigate = useNavigate();
  const location = useLocation();
  const [actionOpen, setActionOpen] = React.useState(false);

  const isActive = (href: string) =>
    href === '/dashboard'
      ? location.pathname === '/dashboard'
      : location.pathname === href || location.pathname.startsWith(href + '/');

  const allowed = (d: Dest) => {
    if (d.feature && !hasFeature(d.feature)) return false;
    if (!d.permission) return true;
    const keys = Array.isArray(d.permission) ? d.permission : [d.permission];
    return can(...keys);
  };
  const left = LEFT_DESTS.filter(allowed);
  const right = RIGHT_DESTS.filter(allowed);
  const moreActive = ![...left, ...right].some((d) => isActive(d.href));

  // Quick-create actions the merchant is permitted to perform.
  const canCreateOrder = can('orders.write');
  const canCreateProduct = can('products.write');
  const newProductRoute = useNewProductRoute();
  const showAction = canCreateOrder || canCreateProduct;
  // Simple mode (PBI 12): + adds a product straight away (no menu).
  const { active: simpleMode } = useSimpleMode();
  const directProduct = simpleMode && canCreateProduct;

  const itemClass = (active: boolean) =>
    cn(
      'relative flex flex-1 flex-col items-center justify-center gap-1 min-h-[56px] px-1 text-[11px] font-medium transition-colors',
      active ? 'text-primary' : 'text-muted-foreground',
    );

  // Tapping a tab brings its page to the top even when you're already on
  // that route. Animate it (smooth) so it reads as a scroll, not a jump —
  // unless the user prefers reduced motion.
  const scrollMainTop = () => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    document.querySelector('main')?.scrollTo({ top: 0, left: 0, behavior: reduce ? 'auto' : 'smooth' });
  };

  const renderDest = (d: Dest) => {
    const active = isActive(d.href);
    return (
      <Link key={d.key} to={d.href} onClick={scrollMainTop} className={itemClass(active)}>
        <span className="relative">
          <d.icon className="h-6 w-6" strokeWidth={active ? 2.4 : 2} />
          {d.badge && pendingOrders > 0 && (
            <span className="absolute -top-1.5 -end-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground tabular-nums">
              {pendingOrders > 99 ? '99+' : pendingOrders}
            </span>
          )}
        </span>
        <span className="truncate max-w-full">{t(`bottom_nav.${d.key}`)}</span>
      </Link>
    );
  };

  return (
    <nav
      data-guide-inset="bottom"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur lg:hidden pb-[env(safe-area-inset-bottom)]"
      aria-label={t('bottom_nav.menu_title')}
    >
      <div className="mx-auto flex max-w-lg items-stretch">
        {left.map(renderDest)}

        {/* Raised centre quick-action — create an order or a product. The
            + rotates 45° into an × while the menu is open. */}
        {showAction && (
          <div className="relative flex flex-1 items-start justify-center">
            {directProduct ? (
              <button
                type="button"
                onClick={() => navigate(newProductRoute)}
                {...guideAttrs('product', 'entry')}
                aria-label={t('bottom_nav.new_product')}
                className="-mt-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-background transition-transform duration-200 active:scale-95"
              >
                <Plus className="h-7 w-7" strokeWidth={2.4} />
              </button>
            ) : (
            <DropdownMenu open={actionOpen} onOpenChange={setActionOpen}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  {...guideMenuAttrs('/dashboard/products', 'auto')}
                  aria-label={t('bottom_nav.create')}
                  className="-mt-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-background transition-transform duration-200 active:scale-95"
                  style={{ transform: actionOpen ? 'rotate(45deg)' : 'rotate(0deg)' }}
                >
                  <Plus className="h-7 w-7" strokeWidth={2.4} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                side="top"
                align="center"
                sideOffset={16}
                className="w-[min(90vw,20rem)] space-y-1.5 p-2"
              >
                {canCreateOrder && (
                  <button
                    type="button"
                    onClick={() => { setActionOpen(false); navigate('/dashboard/orders/new'); }}
                    className="flex w-full items-center gap-3 rounded-xl p-3 text-start transition-colors hover:bg-accent focus:bg-accent focus:outline-none"
                  >
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <ClipboardList className="h-6 w-6" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">{t('bottom_nav.new_order')}</span>
                      <span className="block truncate text-xs text-muted-foreground">{t('bottom_nav.new_order_desc')}</span>
                    </span>
                  </button>
                )}
                {canCreateProduct && (
                  <button
                    type="button"
                    onClick={() => { setActionOpen(false); navigate(newProductRoute); }}
                    {...guideAttrs('product', 'entry')}
                    className="flex w-full items-center gap-3 rounded-xl p-3 text-start transition-colors hover:bg-accent focus:bg-accent focus:outline-none"
                  >
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <PackagePlus className="h-6 w-6" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">{t('bottom_nav.new_product')}</span>
                      <span className="block truncate text-xs text-muted-foreground">{t('bottom_nav.new_product_desc')}</span>
                    </span>
                  </button>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            )}
          </div>
        )}

        {right.map(renderDest)}
        {/* "More" reads as current on any page that has no tab of its own
            (e.g. My store), so the bar always shows where you are. */}
        <button
          type="button"
          onClick={onMore}
          {...guideMenuAttrs('/dashboard/store', 'auto')}
          className={itemClass(moreActive)}
          aria-current={moreActive ? 'page' : undefined}
        >
          <Menu className="h-6 w-6" strokeWidth={moreActive ? 2.4 : 2} />
          <span className="truncate max-w-full">{t('bottom_nav.more')}</span>
        </button>
      </div>
    </nav>
  );
};
