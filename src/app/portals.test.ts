import { describe, expect, it } from 'vitest';

import { companyPortal, consolePortal } from './portals';

describe('portal isWithin', () => {
  it.each(['/console', '/console/users', '/Console/users', '/console%2Fusers', '/CONSOLE'])(
    'the console owns %s and the company portal does not',
    (path) => {
      expect(consolePortal.isWithin(path)).toBe(true);
      expect(companyPortal.isWithin(path)).toBe(false);
    },
  );

  it.each(['/select-company', '/c/company-a', '/consoles', '/%E0%A4%A'])(
    'the company portal owns %s',
    (path) => {
      expect(companyPortal.isWithin(path)).toBe(true);
    },
  );
});
