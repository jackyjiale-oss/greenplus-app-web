import { zodResolver } from '@hookform/resolvers/zod';
import { type QueryObserverResult, useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { useForm, useFormContext } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { FormError, QueryState, StaleBanner } from '@/components/feedback';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { isStepUpCancelled, showSaveError } from '@/core/api';
import { notify } from '@/core/notify';
import { catalogueAppsQueryOptions, type CatalogueApp } from '@/features/catalogue';
import { companyAppsQueryOptions } from '@/features/company-devices';
import { useStaleReload } from '@/hooks/use-stale-reload';
import { formatISODate } from '@/lib/format';

import {
  subscriptionQueryOptions,
  type SubscriptionWithEtag,
  useSubscribe,
  useUpdateSubscription,
} from '../api/subscriptions';
import {
  editSubscriptionFormSchema,
  type EditSubscriptionValues,
  subscribeFormSchema,
  type SubscribeValues,
} from '../schemas/subscription';
import type { CompanyDatabase, CompanyDetail, Subscription } from '../types';

export interface SubscriptionDialogProps {
  companyId: string;
  company: CompanyDetail;
  /** The subscription to edit; without it the dialog subscribes the company to an app. */
  companyAppId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** "2026-12-31" as a local date. `new Date('2026-12-31')` would be UTC midnight, a day early west of UTC. */
function localDate(day: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : undefined;
}

const activeModules = (app: CatalogueApp | undefined) =>
  (app?.modules ?? [])
    .filter((module) => module.isActive)
    .toSorted((a, b) => a.sortOrder - b.sortOrder);

/** Subscribes the company to an app, or edits a subscription. A refusal stays in the dialog with what was typed. */
export function SubscriptionDialog({
  companyId,
  company,
  companyAppId,
  open,
  onOpenChange,
}: SubscriptionDialogProps) {
  // The mutations live here, so a save in flight keeps the dialog alive: closing mid-save and reopening
  // would let the same subscription be sent twice.
  const subscribe = useSubscribe(companyId);
  const update = useUpdateSubscription(companyId, companyAppId ?? '');
  const pending = subscribe.isPending || update.isPending;
  const close = () => {
    onOpenChange(false);
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) onOpenChange(next);
      }}
    >
      <DialogContent>
        {/* Mounted only while open, so each opening starts fresh. */}
        {companyAppId ? (
          <EditSubscription
            companyId={companyId}
            companyAppId={companyAppId}
            company={company}
            update={update}
            onClose={close}
          />
        ) : (
          <SubscribeForm
            companyId={companyId}
            company={company}
            subscribe={subscribe}
            onClose={close}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

/** The databases a subscription may use: the active ones, and the one it already has even if switched off. */
function databaseChoices(company: CompanyDetail, currentId?: string): CompanyDatabase[] {
  return company.databases.filter((database) => database.isActive || database.id === currentId);
}

interface FieldsProps {
  databases: CompanyDatabase[];
  modules: CatalogueApp['modules'];
  editing: boolean;
}

/** The fields both forms share, read from the surrounding form (the subscribe form has one more, the app). */
function SubscriptionFields({ databases, modules, editing }: FieldsProps) {
  const { t } = useTranslation('companies');
  const idPrefix = useId();
  const form = useFormContext<EditSubscriptionValues>();
  return (
    <>
      <FormField
        control={form.control}
        name="databaseId"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('subscription.database')}</FormLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <FormControl>
                <SelectTrigger className="w-full" disabled={databases.length === 0}>
                  <SelectValue placeholder={t('subscription.databasePlaceholder')} />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {databases.map((database) => (
                  <SelectItem key={database.id} value={database.id}>
                    {database.code} ({database.databaseName})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {databases.length === 0 ? (
              <p role="alert" className="text-sm text-destructive">
                {t('subscription.noDatabase')}
              </p>
            ) : null}
            <FormMessage />
          </FormItem>
        )}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          control={form.control}
          name="startDate"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('subscription.startDate')}</FormLabel>
              <FormControl>
                <DatePicker
                  value={localDate(field.value)}
                  placeholder={t('subscription.pickDate')}
                  onChange={(date) => {
                    field.onChange(date ? formatISODate(date) : '');
                  }}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="expiryDate"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('subscription.expiryDate')}</FormLabel>
              <div className="flex gap-2">
                <FormControl>
                  <DatePicker
                    value={localDate(field.value)}
                    placeholder={t('subscription.noEndDate')}
                    onChange={(date) => {
                      field.onChange(date ? formatISODate(date) : '');
                    }}
                  />
                </FormControl>
                {field.value ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      field.onChange('');
                    }}
                  >
                    {t('subscription.clearExpiry')}
                  </Button>
                ) : null}
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      <FormField
        control={form.control}
        name="maxUsers"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('subscription.maxUsers')}</FormLabel>
            <FormControl>
              <Input
                inputMode="numeric"
                autoComplete="off"
                placeholder={t('subscription.unlimited')}
                {...field}
              />
            </FormControl>
            <p className="text-xs text-muted-foreground">{t('subscription.maxUsersHint')}</p>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="moduleIds"
        render={({ field }) => (
          <FormItem>
            <fieldset className="grid gap-3">
              <legend className="text-sm font-medium">{t('subscription.modules')}</legend>
              {modules.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('subscription.chooseAppFirst')}</p>
              ) : (
                modules.map((module) => {
                  const id = `${idPrefix}-${module.id}`;
                  return (
                    <div key={module.id} className="flex items-center gap-2">
                      <Checkbox
                        id={id}
                        checked={field.value.includes(module.id)}
                        onCheckedChange={(checked) => {
                          field.onChange(
                            checked === true
                              ? [...field.value, module.id]
                              : field.value.filter((value) => value !== module.id),
                          );
                        }}
                      />
                      <Label htmlFor={id} className="font-normal">
                        {module.isActive
                          ? module.name
                          : t('subscription.inactiveModule', { name: module.name })}
                      </Label>
                    </div>
                  );
                })
              )}
            </fieldset>
            <FormMessage />
          </FormItem>
        )}
      />
      {editing ? (
        <ul className="grid list-disc gap-1 pl-5 text-sm text-muted-foreground">
          <li>{t('subscription.removeModuleNote')}</li>
          <li>{t('subscription.lowerSeatsNote')}</li>
        </ul>
      ) : null}
    </>
  );
}

function SubscribeForm({
  companyId,
  company,
  subscribe,
  onClose,
}: {
  companyId: string;
  company: CompanyDetail;
  subscribe: ReturnType<typeof useSubscribe>;
  onClose: () => void;
}) {
  const catalogue = useQuery(catalogueAppsQueryOptions());
  const subscribed = useQuery({ ...companyAppsQueryOptions(companyId), staleTime: 0 });
  return (
    <QueryState query={catalogue}>
      {(apps) => (
        <QueryState query={subscribed}>
          {(taken) => (
            <SubscribeFormBody
              company={company}
              subscribe={subscribe}
              // Apps the company already has, by code (the list has no app id), any that are switched off,
              // and any with no active module (there is nothing to subscribe to).
              apps={apps.filter(
                (app) =>
                  app.isActive &&
                  activeModules(app).length > 0 &&
                  !taken.some((existing) => existing.appCode === app.code),
              )}
              catalogue={apps}
              onClose={onClose}
            />
          )}
        </QueryState>
      )}
    </QueryState>
  );
}

function SubscribeFormBody({
  company,
  subscribe,
  apps,
  catalogue,
  onClose,
}: {
  company: CompanyDetail;
  subscribe: ReturnType<typeof useSubscribe>;
  apps: CatalogueApp[];
  catalogue: CatalogueApp[];
  onClose: () => void;
}) {
  const { t } = useTranslation('companies');
  const { t: tCommon } = useTranslation();
  const databases = databaseChoices(company);
  const form = useForm<SubscribeValues>({
    resolver: zodResolver(subscribeFormSchema),
    defaultValues: {
      appId: '',
      databaseId: databases.length === 1 ? (databases[0]?.id ?? '') : '',
      startDate: '',
      expiryDate: '',
      maxUsers: '',
      moduleIds: [],
    },
  });
  const appId = form.watch('appId');
  const failure = form.formState.errors.root?.server?.message;

  const submit = form.handleSubmit(async (values) => {
    form.clearErrors('root');
    try {
      await subscribe.mutateAsync(values);
    } catch (error) {
      if (isStepUpCancelled(error)) return;
      showSaveError(form, error);
      return;
    }
    notify.success(t('subscription.subscribed'));
    onClose();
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
        <DialogHeader>
          <DialogTitle>{t('subscription.subscribeTitle')}</DialogTitle>
          <DialogDescription>{t('subscription.subscribeDescription')}</DialogDescription>
        </DialogHeader>
        <FormField
          control={form.control}
          name="appId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('subscription.app')}</FormLabel>
              <Select
                value={field.value}
                onValueChange={(next) => {
                  field.onChange(next);
                  // The modules belong to the app: a new app starts with none chosen.
                  form.setValue('moduleIds', []);
                }}
              >
                <FormControl>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder={t('subscription.appPlaceholder')} />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {apps.map((app) => (
                    <SelectItem key={app.id} value={app.id}>
                      {app.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        <SubscriptionFields
          databases={databases}
          modules={activeModules(catalogue.find((app) => app.id === appId))}
          editing={false}
        />
        <FormError message={failure} />
        <DialogFooter>
          <Button type="button" variant="outline" disabled={subscribe.isPending} onClick={onClose}>
            {tCommon('actions.cancel')}
          </Button>
          <Button type="submit" disabled={subscribe.isPending || databases.length === 0}>
            {subscribe.isPending ? tCommon('widgets.pending') : t('subscription.subscribeSubmit')}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}

/** Reads the subscription with its ETag when the dialog opens (never from an older cached read). */
function EditSubscription({
  companyId,
  companyAppId,
  company,
  update,
  onClose,
}: {
  companyId: string;
  companyAppId: string;
  company: CompanyDetail;
  update: ReturnType<typeof useUpdateSubscription>;
  onClose: () => void;
}) {
  const query = useQuery({
    ...subscriptionQueryOptions(companyId, companyAppId),
    staleTime: 0,
    gcTime: 0,
  });
  const catalogue = useQuery(catalogueAppsQueryOptions());
  return (
    <QueryState query={query}>
      {(loaded) => (
        // An empty catalogue is not an empty dialog: the subscription's own modules are still editable.
        <QueryState query={catalogue} isEmpty={() => false}>
          {(apps) => (
            <EditSubscriptionForm
              company={company}
              update={update}
              loaded={loaded}
              app={apps.find((app) => app.id === loaded.data.appId)}
              refetch={query.refetch}
              onClose={onClose}
            />
          )}
        </QueryState>
      )}
    </QueryState>
  );
}

const editValuesOf = (subscription: Subscription): EditSubscriptionValues => ({
  databaseId: subscription.databaseId,
  startDate: subscription.startDate.slice(0, 10),
  expiryDate: subscription.expiryDate?.slice(0, 10) ?? '',
  maxUsers: subscription.maxUsers === null ? '' : String(subscription.maxUsers),
  moduleIds: subscription.modules.map((module) => module.id),
});

function EditSubscriptionForm({
  company,
  update,
  loaded,
  app,
  refetch,
  onClose,
}: {
  company: CompanyDetail;
  update: ReturnType<typeof useUpdateSubscription>;
  loaded: SubscriptionWithEtag;
  app: CatalogueApp | undefined;
  refetch: () => Promise<QueryObserverResult<SubscriptionWithEtag>>;
  onClose: () => void;
}) {
  const { t } = useTranslation('companies');
  const { t: tCommon } = useTranslation();
  const databases = databaseChoices(company, loaded.data.databaseId);
  // Every module the subscription bought stays offered (and checked), switched off in the catalogue or not:
  // saving replaces the bought set, so a hidden one would be removed from the company and its members. An
  // inactive module that was not bought is not offered. Without the app in the catalogue, the bought set is all there is.
  const bought = new Set(loaded.data.modules.map((module) => module.id));
  const modules = (
    app ? app.modules.filter((m) => m.isActive || bought.has(m.id)) : loaded.data.modules
  ).toSorted((a, b) => a.sortOrder - b.sortOrder);
  const form = useForm<EditSubscriptionValues>({
    resolver: zodResolver(editSubscriptionFormSchema),
    defaultValues: editValuesOf(loaded.data),
  });
  const { etag, reload } = useStaleReload({
    form,
    initialEtag: loaded.etag,
    refetch,
    toValues: (fresh: SubscriptionWithEtag) => editValuesOf(fresh.data),
  });
  const stale = form.formState.errors.root?.stale?.message;
  const failure = form.formState.errors.root?.server?.message;

  const submit = form.handleSubmit(async (values) => {
    form.clearErrors('root');
    try {
      await update.mutateAsync({ values, etag });
    } catch (error) {
      if (isStepUpCancelled(error)) return;
      showSaveError(form, error);
      return;
    }
    notify.success(t('subscription.saved'));
    onClose();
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
        <DialogHeader>
          <DialogTitle>{t('subscription.editTitle')}</DialogTitle>
          <DialogDescription>
            {t('subscription.editDescription', { app: loaded.data.appName })}
          </DialogDescription>
        </DialogHeader>
        <StaleBanner
          message={stale}
          onReload={() => {
            void reload();
          }}
        />
        <SubscriptionFields databases={databases} modules={modules} editing />
        <FormError message={failure} />
        <DialogFooter>
          <Button type="button" variant="outline" disabled={update.isPending} onClick={onClose}>
            {tCommon('actions.cancel')}
          </Button>
          <Button type="submit" disabled={update.isPending || databases.length === 0}>
            {update.isPending ? tCommon('widgets.pending') : t('edit.submit')}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}
