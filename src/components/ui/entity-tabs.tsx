import type { ReactNode } from 'react';
import { z } from 'zod';

import { useUrlState } from '@/hooks/use-url-state';

import { Tabs, TabsContent, TabsList, TabsTrigger } from './tabs';

export interface EntityTab {
  id: string;
  label: string;
  content: ReactNode;
}

export interface EntityTabsProps {
  tabs: EntityTab[];
  /** The tab shown when `?tab=` is missing or unknown (default: the first). */
  defaultTab?: string;
  /**
   * Drops `?cursor=` when the tab changes. Set it when several tabs hold cursor-paged lists (`useCursorPagination`):
   * they share one URL, and a cursor minted by one list means nothing to another.
   */
  resetCursor?: boolean;
}

// Tab ids vary per page, so the shape only says "a string"; the value is validated against the tabs below.
const shape = { tab: z.string().optional(), cursor: z.string().optional() };

/** Tabs whose selection lives in `?tab=`. Only the active tab's content is mounted. */
export function EntityTabs({ tabs, defaultTab, resetCursor = false }: EntityTabsProps) {
  const [{ tab }, setUrl] = useUrlState(shape);
  const has = (id: string | undefined) => tabs.some((entry) => entry.id === id);
  const fallback = has(defaultTab) ? defaultTab : tabs[0]?.id;
  const active = has(tab) ? tab : fallback;

  return (
    <Tabs
      value={active}
      onValueChange={(next) => {
        setUrl(resetCursor ? { tab: next, cursor: null } : { tab: next }, { replace: true });
      }}
    >
      <TabsList variant="line" className="max-w-full overflow-x-auto">
        {tabs.map((entry) => (
          <TabsTrigger key={entry.id} value={entry.id}>
            {entry.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs
        .filter((entry) => entry.id === active)
        .map((entry) => (
          <TabsContent key={entry.id} value={entry.id}>
            {entry.content}
          </TabsContent>
        ))}
    </Tabs>
  );
}
