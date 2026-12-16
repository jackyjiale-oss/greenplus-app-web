import { queryOptions } from '@tanstack/react-query';
import { z } from 'zod';

import { listAllFiles } from '@/api/generated/endpoints/files/files';
import type { FileStatus } from '@/api/generated/model';
import { type CursorPage, toCursorPage } from '@/core/api';
import type { CursorParams } from '@/hooks/use-cursor-pagination';

import { adminFileSchema } from '../schemas/file';
import type { AdminFile } from '../types';

const filesSchema = z.array(adminFileSchema);

export const adminFilesQueryKey = ['console', 'files'] as const;

export interface AdminFileFilters {
  ownerUserId?: string;
  status?: NonNullable<FileStatus>;
}

/** One page of every user's files. */
export function adminFilesQueryOptions(params: CursorParams & AdminFileFilters) {
  return queryOptions({
    queryKey: [...adminFilesQueryKey, 'list', params],
    queryFn: async ({ signal }): Promise<CursorPage<AdminFile>> => {
      const raw = await listAllFiles(params, undefined, signal);
      return toCursorPage({ ...raw, items: filesSchema.parse(raw.items) });
    },
    placeholderData: (previous) => previous,
  });
}
