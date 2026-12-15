'use strict';

/**
 * Orval input transformer (see orval.config.ts). The API serves every route under /api/v1, and the
 * app's base URL (`VITE_API_BASE_URL`, default `/api/v1`) already carries that prefix, so the
 * generated URLs must start after it: `/auth/me`, not `/api/v1/auth/me`. Paths outside the prefix,
 * such as `/.well-known/jwks.json`, are kept as they are.
 */
const BASE_PATH = '/api/v1';

function stripBasePath(spec) {
  if (!spec.paths) return spec;
  const paths = {};
  for (const [key, item] of Object.entries(spec.paths)) {
    const isUnderBase = key === BASE_PATH || key.startsWith(`${BASE_PATH}/`);
    paths[isUnderBase ? key.slice(BASE_PATH.length) || '/' : key] = item;
  }
  return { ...spec, paths };
}

module.exports = stripBasePath;
module.exports.stripBasePath = stripBasePath;
