import { describe, expect, it } from 'vitest';

import { PERMISSIONS } from './permissions';

describe('PERMISSIONS', () => {
  it('holds the API permission codes, not the template ones', () => {
    expect(PERMISSIONS).toContain('cloudverify.company.view');
    expect(PERMISSIONS).toContain('audit.trails.view');
    expect(PERMISSIONS).not.toContain('items.read' as never);
  });

  it('has 23 codes, all shaped <module>.<resource>.<action>', () => {
    expect(PERMISSIONS).toHaveLength(23);
    for (const code of PERMISSIONS) expect(code).toMatch(/^[a-z]+(\.[a-z_]+)+$/);
  });
});
