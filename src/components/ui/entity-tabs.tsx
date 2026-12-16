import type { ReactNode } from 'react';
import { z } from 'zod';

import { CURSOR_PAGINATION_KEYS } from '@/hooks/use-cursor-pagination';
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
   * Drops the list params `useCursorPagination` owns (`?cursor=`, `?pageSize=`, `?sort=`) when the tab
   * changes. Set it when several tabs hold cursor-paged lists: they share one URL, and one list's cursor or
   * sort means nothing to another (the API answers 400 to a sort field it does not know).
   */
  resetListParams?: boolean;
}

// Tab ids vary per page, so the shape only says "a string"; the value is validated against the tabs below.
// The list keys are in the shape only so a tab switch can clear them; they are never read here.
const shape = {
  tab: z.string().optional(),
  cursor: z.string().optional(),
  pageSize: z.string().optional(),
  sort: z.string().optional(),
};

/** `{ cursor: null, pageSize: null, sort: null }`: the update that removes every list param. */
const CLEARED_LIST_PARAMS = Object.fromEntries(
  CURSOR_PAGINATION_KEYS.map((key) => [key, null]),
) as Record<(typeof CURSOR_PAGINATION_KEYS)[number], null>;

/** Tabs whose selection lives in `?tab=`. Only the active tab's content is mounted. */
export function EntityTabs({ tabs, defaultTab, resetListParams = false }: EntityTabsProps) {
  const [{ tab }, setUrl] = useUrlState(shape);
  const has = (id: string | undefined) => tabs.some((entry) => entry.id === id);
  const fallback = has(defaultTab) ? defaultTab : tabs[0]?.id;
  const active = has(tab) ? tab : fallback;

  return (
    <Tabs
      value={active}
      onValueChange={(next) => {
        setUrl(resetListParams ? { tab: next, ...CLEARED_LIST_PARAMS } : { tab: next }, {
          replace: true,
        });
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
