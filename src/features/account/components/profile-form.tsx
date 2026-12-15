import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { QueryState } from '@/components/feedback';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormDescription,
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
import { Spinner } from '@/components/ui/spinner';
import { isLocale, SUPPORTED_LOCALES } from '@/config/constants';
import { applyServerErrors, getErrorMessage, toAppError } from '@/core/api';
import { useAuth } from '@/core/auth';
import { changeLocale } from '@/core/i18n';
import { notify } from '@/core/notify';
import { useUnsavedChangesWarning } from '@/hooks/use-unsaved-changes-warning';

import { profileQueryOptions, type ProfileWithEtag, useUpdateProfile } from '../api/profile';
import { profileFormSchema, type ProfileFormValues } from '../schemas/account';

/** Every IANA time zone the browser knows (about 400), or just the current one where the list is missing. */
function timeZonesWith(current: string): string[] {
  const supported =
    typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
  return supported.includes(current) ? supported : [current, ...supported].filter(Boolean);
}

function valuesOf(profile: ProfileWithEtag['data']): ProfileFormValues {
  return {
    displayName: profile.displayName,
    locale: isLocale(profile.locale) ? profile.locale : 'en',
    timeZone: profile.timeZone,
  };
}

/** The profile tab: loads the profile (with its ETag) and renders the editable form. */
export function ProfileForm() {
  const query = useQuery(profileQueryOptions());
  return <QueryState query={query}>{(profile) => <ProfileFields profile={profile} />}</QueryState>;
}

function ProfileFields({ profile }: { profile: ProfileWithEtag }) {
  const { t } = useTranslation('account');
  const { t: tCommon } = useTranslation();
  const { refreshUser } = useAuth();
  const query = useQuery(profileQueryOptions());
  const update = useUpdateProfile();
  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: valuesOf(profile.data),
  });
  const timeZones = useMemo(() => timeZonesWith(profile.data.timeZone), [profile.data.timeZone]);
  const stale = form.formState.errors.root?.stale?.message;
  const serverError = form.formState.errors.root?.server?.message;

  useUnsavedChangesWarning(form.formState.isDirty);

  const reload = async () => {
    const fresh = await query.refetch();
    if (fresh.data) {
      form.reset(valuesOf(fresh.data.data));
      form.clearErrors('root');
    }
  };

  const submit = form.handleSubmit(async (values) => {
    form.clearErrors('root');
    try {
      const saved = await update.mutateAsync({ values, etag: profile.etag });
      form.reset(valuesOf(saved.data));
      await refreshUser();
      if (saved.data.locale !== profile.data.locale && isLocale(saved.data.locale)) {
        await changeLocale(saved.data.locale);
      }
      notify.success(t('profile.saved'));
    } catch (error) {
      const appError = toAppError(error);
      if (appError.status === 412) {
        form.setError('root.stale', { type: 'server', message: getErrorMessage(appError) });
      } else if (!applyServerErrors(form, appError) || form.formState.errors.root?.server) {
        form.setError('root.server', { type: 'server', message: getErrorMessage(appError) });
      }
    }
  });

  return (
    <Form {...form}>
      <form noValidate className="grid max-w-xl gap-4" onSubmit={submit}>
        {stale ? (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-md border border-destructive p-3 text-sm text-destructive"
          >
            <span>{stale}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => void reload()}>
              {t('profile.reload')}
            </Button>
          </div>
        ) : null}
        {serverError ? (
          <p role="alert" className="text-sm text-destructive">
            {serverError}
          </p>
        ) : null}
        <div className="grid gap-2">
          <Label htmlFor="account-email">{t('profile.email')}</Label>
          <Input id="account-email" value={profile.data.email} readOnly disabled />
        </div>
        <FormField
          control={form.control}
          name="displayName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('profile.displayName')}</FormLabel>
              <FormControl>
                <Input autoComplete="name" maxLength={100} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="locale"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('profile.locale')}</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {SUPPORTED_LOCALES.map((locale) => (
                    <SelectItem key={locale} value={locale} lang={locale}>
                      {tCommon(`language.names.${locale}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="timeZone"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('profile.timeZone')}</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder={t('profile.timeZonePlaceholder')} />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {timeZones.map((zone) => (
                    <SelectItem key={zone} value={zone}>
                      {zone}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormDescription>{t('profile.timeZoneHint')}</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" className="justify-self-start" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? <Spinner aria-hidden="true" /> : null}
          {t('profile.submit')}
        </Button>
      </form>
    </Form>
  );
}
