import type { AppResponse, ModuleItem, RouteItem } from '@/api/generated/model';

/** A catalogue module: the `ModuleItem` fields plus `version` (its ETag is `"module-<id>-<version>"`). */
export type MockModule = ModuleItem & { version: number };

/** A catalogue app: the `AppResponse` fields plus `version` (its ETag is `"app-<id>-<version>"`). */
export type MockApp = Omit<AppResponse, 'modules'> & { modules: MockModule[]; version: number };

/** An app's gateway route table, with a version of its own (`"routes-<appId>-<version>"`). */
export interface MockAppRoutes {
  routes: RouteItem[];
  version: number;
}

const module_ = (
  id: string,
  code: string,
  name: string,
  sortOrder: number,
  isActive = true,
): MockModule => ({ id, code, name, sortOrder, isActive, version: 1 });

export const initialCatalogueApps = (): MockApp[] => [
  {
    id: 'app-warehouse',
    code: 'warehouse',
    name: 'Warehouse',
    description: 'Receiving, picking and stocktake on the warehouse floor.',
    sortOrder: 1,
    isActive: true,
    minAppVersion: '1.0.0',
    latestAppVersion: '1.4.2',
    version: 1,
    modules: [
      module_('mod-wh-receiving', 'warehouse.receiving', 'Receiving', 1),
      module_('mod-wh-picking', 'warehouse.picking', 'Picking', 2),
      module_('mod-wh-stocktake', 'warehouse.stocktake', 'Stocktake', 3, false),
    ],
  },
  {
    id: 'app-hr',
    code: 'hr',
    name: 'HR Mobile',
    description: 'Leave and claims for employees on the move.',
    sortOrder: 2,
    isActive: true,
    minAppVersion: '1.0.0',
    latestAppVersion: '1.2.0',
    version: 1,
    modules: [
      module_('mod-hr-leave', 'hr.leave', 'Leave', 1),
      module_('mod-hr-claims', 'hr.claims', 'Claims', 2),
    ],
  },
  {
    id: 'app-sales',
    code: 'sales',
    name: 'Sales Order',
    description: null,
    sortOrder: 3,
    isActive: false,
    minAppVersion: null,
    latestAppVersion: null,
    version: 1,
    modules: [module_('mod-sales-orders', 'sales.orders', 'Orders', 1)],
  },
];

export const initialAppRoutes = (): Record<string, MockAppRoutes> => ({
  'app-warehouse': {
    version: 1,
    routes: [
      {
        pathPrefix: 'receiving',
        moduleId: 'mod-wh-receiving',
        moduleCode: 'warehouse.receiving',
        timeoutSeconds: 30,
        maxBodyKb: 512,
        isActive: true,
      },
      {
        pathPrefix: 'picking',
        moduleId: 'mod-wh-picking',
        moduleCode: 'warehouse.picking',
        timeoutSeconds: null,
        maxBodyKb: null,
        isActive: true,
      },
      {
        pathPrefix: 'stock',
        moduleId: null,
        moduleCode: null,
        timeoutSeconds: null,
        maxBodyKb: null,
        isActive: false,
      },
    ],
  },
  'app-hr': { version: 1, routes: [] },
  'app-sales': { version: 1, routes: [] },
});
