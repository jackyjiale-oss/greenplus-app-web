import { HttpResponse } from 'msw';

interface ProblemExtra {
  errors?: Record<string, string[]>;
  /** The error code's parameters (`params`), for example `{ prefix: 'stock' }`. */
  params?: Record<string, string>;
  headers?: Record<string, string>;
}

/** An RFC 9457 ProblemDetails response, shaped like the API's (`code`, `detail`, `traceId`, `errors`, `params`). */
export function problem(
  status: number,
  code: string,
  detail?: string,
  extra: ProblemExtra = {},
): Response {
  const body: Record<string, unknown> = {
    status,
    code,
    detail: detail ?? code,
    traceId: 'mock-trace',
  };
  if (extra.errors) body.errors = extra.errors;
  if (extra.params) body.params = extra.params;
  return new HttpResponse(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/problem+json', ...extra.headers },
  });
}
