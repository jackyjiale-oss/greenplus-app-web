import type { AdminFileListItemResponse } from '@/api/generated/model';

import { MOCK_USER_IDS } from './users';

export type MockAdminFile = AdminFileListItemResponse;

/** The newest file; each older one is a minute earlier. */
const NEWEST_MS = Date.UTC(2026, 11, 10, 10, 0, 0);
const COUNT = 15;

const OWNERS = [MOCK_USER_IDS.superadmin, 'user-acme-01', 'user-acme-02'] as const;
const KINDS = ['Image', 'Document', 'Video'] as const;
const CONTENT_TYPES = {
  Image: 'image/png',
  Document: 'application/pdf',
  Video: 'video/mp4',
} as const;
const EXTENSIONS = { Image: 'png', Document: 'pdf', Video: 'mp4' } as const;
const SIZES = { Image: 1_536_000, Document: 245_760, Video: 48_234_496 } as const;
type Dimensions = readonly [width: number, height: number];
const IMAGE_SIZES: readonly [Dimensions, ...Dimensions[]] = [
  [1920, 1080],
  [1024, 768],
  [640, 480],
];

/** Two are still being scanned and one was quarantined; the other twelve are available. */
const SCANNING = new Set([3, 6]);
const QUARANTINED = new Set([7]);

/** The item at `index`, wrapping round. */
const cycle = <T>(items: readonly [T, ...T[]], index: number): T =>
  items[index % items.length] ?? items[0];

/**
 * 15 files, newest first, over the superadmin and two company users. Images carry their dimensions and a
 * thumbnail; documents and videos have neither.
 */
export const initialAdminFiles = (): MockAdminFile[] =>
  Array.from({ length: COUNT }, (_, index): MockAdminFile => {
    const kind = cycle(KINDS, index);
    const [width, height] = kind === 'Image' ? cycle(IMAGE_SIZES, index / 3) : [null, null];
    const number = String(index + 1).padStart(2, '0');
    return {
      id: `file-${number}`,
      ownerUserId: cycle(OWNERS, index),
      fileName: `${kind.toLowerCase()}-${number}.${EXTENSIONS[kind]}`,
      contentType: CONTENT_TYPES[kind],
      kind,
      status: SCANNING.has(index)
        ? 'Scanning'
        : QUARANTINED.has(index)
          ? 'Quarantined'
          : 'Available',
      sizeBytes: SIZES[kind] + index * 1024,
      width,
      height,
      hasThumbnail: kind === 'Image',
      createdAt: new Date(NEWEST_MS - index * 60_000).toISOString(),
    };
  });
