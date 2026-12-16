import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import type { RouteItem } from '@/api/generated/model';
import { FormError, QueryState, StaleBanner } from '@/components/feedback';
import { Button } from '@/components/ui/button';
import { createDataTableColumnHelper, DataTable } from '@/components/ui/data-table';
import { Form, FormControl, FormField, FormItem, FormMessage } from '@/components/ui/form';
import { Add, Delete } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { getErrorMessage, isStepUpCancelled, showSaveError, toAppError } from '@/core/api';
import { useAuth } from '@/core/auth';
import { notify, useConfirm } from '@/core/notify';

import { type AppRoutesWithEtag, appRoutesQueryOptions, useSetAppRoutes } from '../api/routes';
import {
  ANY_MODULE,
  MAX_TIMEOUT_SECONDS,
  type RoutesFormValues,
  routesFormSchema,
} from '../schemas/routes';
import type { CatalogueApp, CatalogueModule } from '../types';
import { ActiveBadge } from './active-badge';

const PREFIX_TAKEN = 'cloudverify.route_prefix_taken';

const blankRoute = (): RoutesFormValues['routes'][number] => ({
  pathPrefix: '',
  moduleId: ANY_MODULE,
  timeoutSeconds: '',
  maxBodyKb: '',
  isActive: true,
});

const valuesOf = (routes: RouteItem[]): RoutesFormValues => ({
  routes: routes.map((route) => ({
    pathPrefix: route.pathPrefix,
    moduleId: route.moduleId ?? ANY_MODULE,
    timeoutSeconds: route.timeoutSeconds === null ? '' : String(route.timeoutSeconds),
    maxBodyKb: route.maxBodyKb === null ? '' : String(route.maxBodyKb),
    isActive: route.isActive,
  })),
});

/** An empty number box is no limit (`null`), never 0. */
const limitOf = (value: string) => (value === '' ? null : Number(value));

const toRouteItems = (values: RoutesFormValues): RouteItem[] =>
  values.routes.map((route) => ({
    pathPrefix: route.pathPrefix,
    moduleId: route.moduleId === ANY_MODULE ? null : route.moduleId,
    moduleCode: null,
    timeoutSeconds: limitOf(route.timeoutSeconds),
    maxBodyKb: limitOf(route.maxBodyKb),
    isActive: route.isActive,
  }));

/** The app's gateway routes: an editable table for those who manage the catalogue, a plain one for the rest. */
export function AppRoutesTab({ app }: { app: CatalogueApp }) {
  const { t } = useTranslation('catalogue');
  const { hasPermission } = useAuth();
  const canManage = hasPermission('cloudverify.catalog.manage');
  const query = useQuery(appRoutesQueryOptions(app.id));

  return (
    <section aria-labelledby="app-routes-heading" className="grid gap-4">
      <div className="grid gap-1">
        <h2 id="app-routes-heading" className="text-lg font-semibold">
          {t('routes.label')}
        </h2>
        <p className="text-sm text-muted-foreground">{t('routes.description')}</p>
      </div>
      <QueryState query={query}>
        {(routes) =>
          canManage ? (
            <RoutesEditor app={app} routes={routes} refetch={query.refetch} />
          ) : (
            <RoutesTable app={app} routes={routes.data} />
          )
        }
      </QueryState>
    </section>
  );
}

const column = createDataTableColumnHelper<RouteItem>();
const getRowId = (row: RouteItem) => row.pathPrefix;

function RoutesTable({ app, routes }: { app: CatalogueApp; routes: RouteItem[] }) {
  const { t } = useTranslation('catalogue');
  const columns = useMemo(
    () =>
      column.columns([
        column.display({
          id: 'prefix',
          header: t('routes.columns.prefix'),
          cell: ({ row }) => row.original.pathPrefix,
        }),
        column.display({
          id: 'module',
          header: t('routes.columns.module'),
          cell: ({ row }) =>
            row.original.moduleId === null
              ? t('routes.anyModule')
              : (app.modules.find((m) => m.id === row.original.moduleId)?.name ??
                row.original.moduleCode ??
                row.original.moduleId),
        }),
        column.display({
          id: 'timeout',
          header: t('routes.columns.timeout'),
          cell: ({ row }) =>
            row.original.timeoutSeconds === null
              ? t('routes.noLimit')
              : t('routes.seconds', { count: Number(row.original.timeoutSeconds) }),
        }),
        column.display({
          id: 'maxBody',
          header: t('routes.columns.maxBody'),
          cell: ({ row }) =>
            row.original.maxBodyKb === null
              ? t('routes.noLimit')
              : t('routes.kilobytes', { count: Number(row.original.maxBodyKb) }),
        }),
        column.display({
          id: 'status',
          header: t('routes.columns.status'),
          cell: ({ row }) => <ActiveBadge isActive={row.original.isActive} />,
        }),
      ]),
    [t, app.modules],
  );

  return (
    <DataTable
      caption={t('routes.label')}
      columns={columns}
      data={routes}
      getRowId={getRowId}
      empty={t('routes.empty')}
    />
  );
}

interface RoutesEditorProps {
  app: CatalogueApp;
  routes: AppRoutesWithEtag;
  refetch: () => Promise<{ data?: AppRoutesWithEtag; error: unknown; isError: boolean }>;
}

function RoutesEditor({ app, routes, refetch }: RoutesEditorProps) {
  const { data: loadedRoutes, etag: loadedEtag } = routes;
  const { t } = useTranslation('catalogue');
  const { t: tCommon } = useTranslation();
  const confirm = useConfirm();
  const save = useSetAppRoutes(app.id);
  const form = useForm<RoutesFormValues>({
    resolver: zodResolver(routesFormSchema),
    defaultValues: valuesOf(loadedRoutes),
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'routes' });
  const { isDirty } = form.formState;
  // The ETag the edits were made under follows the page while nothing is edited, and stays put once
  // something is, so a change someone else made meanwhile is a 412 and not silently overwritten.
  const [etag, setEtag] = useState(loadedEtag);
  // Adjusted while rendering, not in an effect: a clean form takes the ETag the page has.
  if (!isDirty && etag !== loadedEtag) setEtag(loadedEtag);

  useEffect(() => {
    if (isDirty) return;
    form.reset(valuesOf(loadedRoutes));
  }, [form, isDirty, loadedRoutes]);

  const stale = form.formState.errors.root?.stale?.message;
  const failure = form.formState.errors.root?.server?.message;

  const reload = async () => {
    const fresh = await refetch();
    if (fresh.isError || !fresh.data) {
      form.setError('root.server', { type: 'server', message: getErrorMessage(fresh.error) });
      return;
    }
    form.reset(valuesOf(fresh.data.data));
    setEtag(fresh.data.etag);
    form.clearErrors('root');
  };

  /** Marks every row whose prefix is the one the API named. It ignores case: the API does. */
  const markPrefix = (prefix: string) => {
    form.getValues('routes').forEach((route, index) => {
      if (route.pathPrefix.trim().toLowerCase() === prefix.toLowerCase()) {
        form.setError(`routes.${String(index)}.pathPrefix` as `routes.${number}.pathPrefix`, {
          type: 'server',
          message: t('routes.validation.duplicate'),
        });
      }
    });
  };

  const submit = form.handleSubmit(async (values) => {
    form.clearErrors('root');
    // A loaded prefix (the form's defaults are the rows as last loaded) that is not among the rows being
    // saved counts as removed, so renaming a prefix counts too: requests to the old one stop reaching the backend.
    const loaded = form.formState.defaultValues?.routes ?? [];
    const removed = loaded.filter(
      (route) => !values.routes.some((row) => row.pathPrefix === route?.pathPrefix),
    ).length;
    if (removed > 0) {
      const ok = await confirm({
        title: t('routes.remove.title'),
        description: t('routes.remove.description', { count: removed }),
        confirmLabel: t('routes.remove.confirm'),
        destructive: true,
      });
      if (!ok) return;
    }
    try {
      await save.mutateAsync({ routes: toRouteItems(values), etag });
    } catch (error) {
      if (isStepUpCancelled(error)) return;
      showSaveError(form, error);
      const refusal = toAppError(error);
      const prefix = refusal.params?.prefix;
      if (refusal.code === PREFIX_TAKEN && typeof prefix === 'string') markPrefix(prefix);
      return;
    }
    notify.success(t('routes.saved'));
    // Clean again: the effect above takes the routes and ETag the save refreshed.
    form.reset(values);
  });

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={(event) => {
          void submit(event);
        }}
        className="grid gap-4"
      >
        <StaleBanner
          message={stale}
          onReload={() => {
            void reload();
          }}
        />
        {fields.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('routes.empty')}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('routes.columns.prefix')}</TableHead>
                <TableHead>{t('routes.columns.module')}</TableHead>
                <TableHead>{t('routes.columns.timeout')}</TableHead>
                <TableHead>{t('routes.columns.maxBody')}</TableHead>
                <TableHead>{t('routes.columns.active')}</TableHead>
                <TableHead>
                  <span className="sr-only">{t('routes.columns.actions')}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {fields.map((field, index) => {
                const n = index + 1;
                return (
                  <TableRow key={field.id} className="align-top">
                    <TableCell>
                      <FormField
                        control={form.control}
                        name={`routes.${String(index)}.pathPrefix` as `routes.${number}.pathPrefix`}
                        render={({ field: input }) => (
                          <FormItem>
                            <FormControl>
                              <Input
                                autoComplete="off"
                                aria-label={t('routes.row.prefix', { n })}
                                {...input}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </TableCell>
                    <TableCell>
                      <FormField
                        control={form.control}
                        name={`routes.${String(index)}.moduleId` as `routes.${number}.moduleId`}
                        render={({ field: input }) => (
                          <FormItem>
                            <Select value={input.value} onValueChange={input.onChange}>
                              <FormControl>
                                <SelectTrigger
                                  className="w-full"
                                  aria-label={t('routes.row.module', { n })}
                                >
                                  <SelectValue />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value={ANY_MODULE}>{t('routes.anyModule')}</SelectItem>
                                {app.modules.map((module: CatalogueModule) => (
                                  <SelectItem key={module.id} value={module.id}>
                                    {module.isActive
                                      ? module.name
                                      : t('routes.inactiveModule', { name: module.name })}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </TableCell>
                    <TableCell>
                      <FormField
                        control={form.control}
                        name={
                          `routes.${String(index)}.timeoutSeconds` as `routes.${number}.timeoutSeconds`
                        }
                        render={({ field: input }) => (
                          <FormItem>
                            <FormControl>
                              <Input
                                inputMode="numeric"
                                autoComplete="off"
                                placeholder={t('routes.noLimit')}
                                aria-label={t('routes.row.timeout', { n })}
                                {...input}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </TableCell>
                    <TableCell>
                      <FormField
                        control={form.control}
                        name={`routes.${String(index)}.maxBodyKb` as `routes.${number}.maxBodyKb`}
                        render={({ field: input }) => (
                          <FormItem>
                            <FormControl>
                              <Input
                                inputMode="numeric"
                                autoComplete="off"
                                placeholder={t('routes.noLimit')}
                                aria-label={t('routes.row.maxBody', { n })}
                                {...input}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </TableCell>
                    <TableCell>
                      <FormField
                        control={form.control}
                        name={`routes.${String(index)}.isActive` as `routes.${number}.isActive`}
                        render={({ field: input }) => (
                          <FormItem>
                            <FormControl>
                              <Switch
                                aria-label={t('routes.row.active', { n })}
                                checked={input.value}
                                onCheckedChange={input.onChange}
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                    </TableCell>
                    <TableCell>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={t('routes.row.remove', { n })}
                        onClick={() => {
                          remove(index);
                        }}
                      >
                        <Delete aria-hidden="true" />
                        {t('routes.remove.action')}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        <p className="text-sm text-muted-foreground">
          {t('routes.limitsHint', { max: MAX_TIMEOUT_SECONDS })}
        </p>
        <FormError message={failure} />
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              append(blankRoute());
            }}
          >
            <Add aria-hidden="true" />
            {t('routes.add')}
          </Button>
          <Button type="submit" disabled={!isDirty || save.isPending}>
            {save.isPending ? tCommon('widgets.pending') : t('routes.save')}
          </Button>
        </div>
      </form>
    </Form>
  );
}
