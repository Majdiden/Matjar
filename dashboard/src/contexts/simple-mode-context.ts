import { createContext, useContext } from 'react';
import type { DashboardPrefs } from '../lib/api-client';
import type { ExtraToolKey } from '../lib/simpleMode';

/**
 * Simple-mode dashboard (PBI 12): whether this store sees the short home and
 * menu, and the merchant's choices (all tools, extra tools on, hidden
 * suggestions). Provided by SimpleModeProvider in the dashboard layout.
 */
export interface SimpleModeContextType {
  /** The store has the `dashboard.simpleMode` flag. */
  available: boolean;
  /** Simple mode applies now (flag on and the merchant has not chosen all tools). */
  active: boolean;
  prefs: DashboardPrefs;
  /** The user may change the preferences (settings.write). */
  canEdit: boolean;
  setAllTools: (on: boolean) => void;
  setTool: (key: ExtraToolKey, on: boolean) => void;
  /** Hide a home suggestion for good. */
  dismiss: (key: string) => void;
}

export const EMPTY_DASHBOARD_PREFS: DashboardPrefs = { allTools: false, tools: [], dismissed: [] };

export const SimpleModeContext = createContext<SimpleModeContextType | undefined>(undefined);

const OFF: SimpleModeContextType = {
  available: false,
  active: false,
  prefs: EMPTY_DASHBOARD_PREFS,
  canEdit: false,
  setAllTools: () => {},
  setTool: () => {},
  dismiss: () => {},
};

/** Outside the dashboard layout simple mode is simply off. */
export function useSimpleMode(): SimpleModeContextType {
  return useContext(SimpleModeContext) ?? OFF;
}
