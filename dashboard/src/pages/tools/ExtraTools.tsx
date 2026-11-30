/**
 * Extra tools (PBI 12): the tools simple mode keeps out of the way. The
 * merchant turns on what they need (it then appears in their menu) or
 * switches to every tool. The tool the home screen suggests right now is
 * marked. Nothing is deleted: a tool's page works whether it is on or not.
 */
import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Building2, FolderTree, Gift, Globe, Layers, MessageSquare, Tag, UserCog, Users,
} from 'lucide-react';
import { PageHeader } from '../../components/PageHeader';
import { Switch } from '../../components/ui/switch';
import { Button } from '../../components/ui/button';
import { useSimpleMode } from '../../contexts/simple-mode-context';
import { EXTRA_TOOLS, type ExtraToolKey } from '../../lib/simpleMode';

const ICONS: Record<ExtraToolKey, React.ElementType> = {
  categories: FolderTree,
  discounts: Tag,
  customers: Users,
  reviews: MessageSquare,
  staff: UserCog,
  domains: Globe,
  collections: Layers,
  gift_cards: Gift,
};

export const ExtraTools: React.FC = () => {
  const { t } = useTranslation('simple');
  const simple = useSimpleMode();
  const on = new Set(simple.prefs.tools);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={t('tools.title')} description={t('tools.intro')} />
      {!simple.canEdit && <p className="text-sm text-muted-foreground">{t('tools.read_only')}</p>}

      <ul className="divide-y rounded-2xl border bg-card shadow-sm">
        {EXTRA_TOOLS.map((tool) => {
          const Icon = ICONS[tool.key] ?? Building2;
          const id = `tool-${tool.key}`;
          const enabled = on.has(tool.key) || simple.prefs.allTools;
          return (
            <li key={tool.key} className="flex items-center gap-3 p-3 sm:p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <label htmlFor={id} className="block font-semibold">{t(`tools.items.${tool.key}.title`)}</label>
                <p className="text-sm text-muted-foreground">{t(`tools.items.${tool.key}.desc`)}</p>
              </div>
              {enabled && (
                <Button asChild variant="ghost" size="sm" className="h-10 shrink-0 text-primary">
                  <Link to={tool.href}>{t('tools.open')}</Link>
                </Button>
              )}
              <Switch
                id={id}
                checked={enabled}
                disabled={!simple.canEdit || simple.prefs.allTools}
                onCheckedChange={(v) => simple.setTool(tool.key, v)}
              />
            </li>
          );
        })}
      </ul>

      {simple.available && (
        <div className="flex items-center gap-3 rounded-2xl border bg-card p-3 shadow-sm sm:p-4">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              {simple.prefs.allTools ? t('tools.back_simple.title') : t('tools.all_tools.title')}
            </p>
            <p className="text-sm text-muted-foreground">
              {simple.prefs.allTools ? t('tools.back_simple.desc') : t('tools.all_tools.desc')}
            </p>
          </div>
          <Button
            variant={simple.prefs.allTools ? 'default' : 'outline'}
            className="h-11 shrink-0"
            disabled={!simple.canEdit}
            onClick={() => simple.setAllTools(!simple.prefs.allTools)}
          >
            {simple.prefs.allTools ? t('tools.back_simple.action') : t('tools.all_tools.action')}
          </Button>
        </div>
      )}
    </div>
  );
};

export default ExtraTools;
