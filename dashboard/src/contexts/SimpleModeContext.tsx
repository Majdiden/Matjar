import React, { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { api, type DashboardPrefs } from '../lib/api-client';
import { useAuth } from './auth-context';
import { useFeatures } from './features-context';
import { readJson, useStoreKey, writeJson } from '../hooks/useStoreProfile';
import { isSimpleModeActive, toggleTool, type ExtraToolKey } from '../lib/simpleMode';
import { EMPTY_DASHBOARD_PREFS, SimpleModeContext } from './simple-mode-context';

const CACHE_PREFIX = 'matjar.dashboardPrefs.v1:';

/**
 * Loads the simple-mode preferences once per store and keeps a cached copy,
 * so the right home and menu show at once, also offline. Changes apply in
 * the dashboard straight away and are saved in the background; a failed save
 * puts the previous choice back and says so.
 */
export const SimpleModeProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { t } = useTranslation('simple');
  const { can } = useAuth();
  const { hasFeature } = useFeatures();
  const storeKey = useStoreKey();
  const cacheKey = CACHE_PREFIX + storeKey;
  const available = hasFeature('dashboard.simpleMode');
  const canEdit = can('settings.write');

  const [prefs, setPrefs] = useState<DashboardPrefs>(() => readJson<DashboardPrefs>(cacheKey) ?? EMPTY_DASHBOARD_PREFS);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const store = useCallback(
    (next: DashboardPrefs) => {
      setPrefs(next);
      writeJson(cacheKey, next);
    },
    [cacheKey],
  );

  // A store switch reads that store's cached copy first.
  useEffect(() => {
    setPrefs(readJson<DashboardPrefs>(cacheKey) ?? EMPTY_DASHBOARD_PREFS);
  }, [cacheKey]);

  useEffect(() => {
    if (!available || !can('settings.read', 'settings.write')) return;
    let alive = true;
    api.onboarding
      .get()
      .then((res) => {
        const d = res?.data?.dashboard;
        if (alive && d) store(d);
      })
      .catch(() => {
        /* offline: the cached copy stays */
      });
    return () => {
      alive = false;
    };
  }, [available, can, store]);

  const save = useCallback(
    (patch: Partial<DashboardPrefs>, body: { allTools?: boolean; tools?: string[]; dismiss?: string }) => {
      const before = prefsRef.current;
      store({ ...before, ...patch });
      api.onboarding
        .updateDashboard(body)
        .then((res) => {
          const d = res?.data?.dashboard;
          if (d) store(d);
        })
        .catch(() => {
          store(before);
          toast.error(t('save_failed'));
        });
    },
    [store, t],
  );

  const setAllTools = useCallback((on: boolean) => save({ allTools: on }, { allTools: on }), [save]);

  const setTool = useCallback(
    (key: ExtraToolKey, on: boolean) => {
      const tools = toggleTool(prefsRef.current.tools, key, on);
      save({ tools }, { tools });
    },
    [save],
  );

  const dismiss = useCallback(
    (key: string) => {
      const current = prefsRef.current.dismissed;
      if (current.includes(key)) return;
      save({ dismissed: [...current, key] }, { dismiss: key });
    },
    [save],
  );

  const value = useMemo(
    () => ({
      available,
      active: isSimpleModeActive(available, prefs),
      prefs,
      canEdit,
      setAllTools,
      setTool,
      dismiss,
    }),
    [available, prefs, canEdit, setAllTools, setTool, dismiss],
  );

  return <SimpleModeContext.Provider value={value}>{children}</SimpleModeContext.Provider>;
};
