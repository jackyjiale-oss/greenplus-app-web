// Copies the greenplus-app-api OpenAPI snapshot to openapi/openapi.json (docs/api-codegen.md).
// Usage: pnpm api:sync [--from <path to the snapshot>]
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const defaultSource = resolve(
  root,
  '../greenplus-app-api/tests/greenplus_app_api.IntegrationTests/Documentation/OpenApiSnapshotTests.OpenApi_document_matches_snapshot.verified.json',
);
const target = resolve(root, 'openapi/openapi.json');

const args = process.argv.slice(2);
const fromIndex = args.indexOf('--from');
let source = defaultSource;
if (fromIndex !== -1) {
  const value = args[fromIndex + 1];
  if (!value || value.startsWith('--')) {
    console.error('api:sync: --from needs a path to the OpenAPI snapshot.');
    process.exit(1);
  }
  source = resolve(process.cwd(), value);
}

if (!existsSync(source)) {
  console.error(
    `api:sync: the API snapshot was not found at ${source}.\n` +
      'Clone greenplus-app-api next to this repository, or pass --from <path>.',
  );
  process.exit(1);
}

mkdirSync(dirname(target), { recursive: true });
copyFileSync(source, target);
console.log(`api:sync: copied ${source} to ${target}`);
