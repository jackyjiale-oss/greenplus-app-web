import { delay, http, HttpResponse } from 'msw';

import { apiUrl } from '../api-url';
import { cursorPage } from '../cursor';
import { mockDb } from '../db';
import { problem } from '../problem';
import { authorize, Errors } from './helpers';

const STATUSES: readonly string[] = ['Scanning', 'Available', 'Quarantined'];

function listAllFiles(request: Request): Response {
  const session = authorize(request, 'files.files.view');
  if (session instanceof Response) return session;
  const url = new URL(request.url);
  const sort = url.searchParams.get('sort') ?? '-createdAt';
  if (sort !== '-createdAt' && sort !== 'createdAt') {
    return problem(400, 'pagination.invalid_sort', `The sort '${sort}' is not supported.`);
  }
  const ownerUserId = (url.searchParams.get('ownerUserId') ?? '').trim();
  const status = (url.searchParams.get('status') ?? '').trim();
  const errors = new Errors();
  if (status && !STATUSES.includes(status)) errors.add('Status', `'${status}' is not a status.`);
  if (errors.response) return errors.response;

  const direction = sort.startsWith('-') ? -1 : 1;
  const files = mockDb.adminFiles
    .filter((f) => !ownerUserId || f.ownerUserId === ownerUserId)
    .filter((f) => !status || f.status === status)
    .sort((a, b) => direction * (Date.parse(a.createdAt) - Date.parse(b.createdAt)));
  return HttpResponse.json(cursorPage(files, url));
}

export const adminFilesHandlers = [
  http.get(apiUrl('/admin/files'), async ({ request }) => {
    await delay();
    return listAllFiles(request);
  }),
];
