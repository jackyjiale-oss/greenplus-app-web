import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { FormError, QueryState } from '@/components/feedback';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { isLocale, SUPPORTED_LOCALES } from '@/config/constants';
import { paths } from '@/config/paths';
import { getErrorMessage, isStepUpCancelled, showSaveError } from '@/core/api';
import { useAuth } from '@/core/auth';
import { notify } from '@/core/notify';
import { allRolesQueryOptions } from '@/features/roles';

import { useCreateUser } from '../api/users';
import { createUserFormSchema, type CreateUserValues } from '../schemas/user';

type Create = ReturnType<typeof useCreateUser>;

export interface CreateUserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Invites a user, then opens their page. A refusal stays in the dialog with what was typed. */
export function CreateUserDialog({ open, onOpenChange }: CreateUserDialogProps) {
  const create = useCreateUser();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!create.isPending) onOpenChange(next);
      }}
    >
      <DialogContent>
        {/* Mounted only while open, so each opening starts empty, in the current language. */}
        <CreateUserForm create={create} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function CreateUserForm({ create, onClose }: { create: Create; onClose: () => void }) {
  const { t, i18n } = useTranslation('users');
  const { t: tCommon } = useTranslation();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const canChooseRoles = hasPermission('auth.user.assign_roles') && hasPermission('auth.role.view');
  const form = useForm<CreateUserValues>({
    resolver: zodResolver(createUserFormSchema),
    defaultValues: {
      email: '',
      displayName: '',
      locale: isLocale(i18n.resolvedLanguage) ? i18n.resolvedLanguage : 'en',
      roleIds: [],
    },
  });
  const failure = form.formState.errors.root?.server?.message;
  const chosen = form.watch('roleIds');

  const submit = form.handleSubmit(async (values) => {
    form.clearErrors('root');
    let created: { id: string };
    try {
      created = await create.mutateAsync(values);
    } catch (error) {
      if (isStepUpCancelled(error)) return;
      showSaveError(form, error);
      return;
    }
    notify.success(t('create.done', { email: values.email }));
    onClose();
    void navigate(paths.console.user(created.id));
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
          <DialogTitle>{t('create.title')}</DialogTitle>
          <DialogDescription>{t('create.description')}</DialogDescription>
        </DialogHeader>
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('create.email')}</FormLabel>
              <FormControl>
                <Input type="email" autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="displayName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('create.displayName')}</FormLabel>
              <FormControl>
                <Input autoComplete="off" {...field} />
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
              <FormLabel>{t('create.locale')}</FormLabel>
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
        {canChooseRoles ? (
          <FormField
            control={form.control}
            name="roleIds"
            render={({ field }) => (
              <fieldset className="grid gap-2">
                <legend className="mb-1 text-sm font-medium">{t('create.roles')}</legend>
                <RoleChoices value={field.value} onChange={field.onChange} />
                {chosen.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('create.rolesHint')}</p>
                ) : null}
              </fieldset>
            )}
          />
        ) : null}
        <FormError message={failure} />
        <DialogFooter>
          <Button type="button" variant="outline" disabled={create.isPending} onClick={onClose}>
            {tCommon('actions.cancel')}
          </Button>
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? tCommon('widgets.pending') : t('create.submit')}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}

function RoleChoices({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const { t } = useTranslation('roles');
  const { t: tCommon } = useTranslation();
  const idPrefix = useId();
  const query = useQuery(allRolesQueryOptions());
  return (
    <QueryState
      query={query}
      loading={<p className="text-sm text-muted-foreground">{t('picker.loading')}</p>}
      empty={<p className="text-sm text-muted-foreground">{t('picker.empty')}</p>}
      error={(error, retry) => (
        <div className="flex items-center justify-between gap-3 text-sm text-destructive">
          <span role="alert">{getErrorMessage(error)}</span>
          <Button type="button" variant="outline" size="sm" onClick={retry}>
            {tCommon('actions.retry')}
          </Button>
        </div>
      )}
    >
      {(roles) =>
        roles.map((role) => {
          const id = `${idPrefix}-${role.id}`;
          return (
            <div key={role.id} className="flex items-center gap-2">
              <Checkbox
                id={id}
                checked={value.includes(role.id)}
                onCheckedChange={(checked) => {
                  onChange(
                    checked === true ? [...value, role.id] : value.filter((v) => v !== role.id),
                  );
                }}
              />
              <Label htmlFor={id} className="font-normal">
                {role.name}
              </Label>
            </div>
          );
        })
      }
    </QueryState>
  );
}
