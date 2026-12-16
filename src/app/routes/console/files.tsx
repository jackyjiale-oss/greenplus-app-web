import { RequirePermission } from '@/core/auth';
import { FilesPage } from '@/features/files-admin';

/** `/console/files`: Every user's files. Needs `files.files.view`. */
export function Component() {
  return (
    <RequirePermission permission="files.files.view">
      <FilesPage />
    </RequirePermission>
  );
}
