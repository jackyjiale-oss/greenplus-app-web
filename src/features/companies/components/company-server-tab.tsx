import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { DetailList } from '@/components/ui/detail-list';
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
import { applyServerErrors, getErrorMessage, isStepUpCancelled } from '@/core/api';
import { Can } from '@/core/auth';
import { notify } from '@/core/notify';
import { formatDateTime } from '@/lib/format';

import { useSetCompanyServer } from '../api/company';
import { connectionStringFormSchema, type ConnectionStringValues } from '../schemas/company';
import type { CompanyDetail } from '../types';

/** The company's server login: which server, and when it last changed. The string is never shown. */
export function CompanyServerTab({ company }: { company: CompanyDetail }) {
  const { t } = useTranslation('companies');
  const [open, setOpen] = useState(false);
  const { server } = company;

  return (
    <div className="grid gap-6">
      {server ? (
        <DetailList
          items={[
            { label: t('server.server'), value: server.serverDisplay },
            {
              label: t('server.changed'),
              value: t('company.details.changedBy', {
                when: formatDateTime(server.secretChangedAt),
                who: server.secretChangedBy,
              }),
            },
          ]}
        />
      ) : (
        <p className="text-sm text-muted-foreground">{t('server.none')}</p>
      )}
      <Can permission="cloudverify.server.manage">
        <div>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setOpen(true);
            }}
          >
            {server ? t('server.replace') : t('server.set')}
          </Button>
        </div>
        <ConnectionStringDialog
          companyId={company.id}
          replacing={server !== null}
          open={open}
          onOpenChange={setOpen}
        />
      </Can>
    </div>
  );
}

type SetServer = ReturnType<typeof useSetCompanyServer>;

function ConnectionStringDialog({
  companyId,
  replacing,
  open,
  onOpenChange,
}: {
  companyId: string;
  replacing: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation('companies');
  const setServer = useSetCompanyServer(companyId);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!setServer.isPending) onOpenChange(next);
      }}
    >
      <DialogContent>
        {/* Mounted only while open, so the input is always empty when the dialog opens. */}
        <ConnectionStringForm
          title={replacing ? t('server.replace') : t('server.set')}
          setServer={setServer}
          onClose={() => {
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function ConnectionStringForm({
  title,
  setServer,
  onClose,
}: {
  title: string;
  setServer: SetServer;
  onClose: () => void;
}) {
  const { t } = useTranslation('companies');
  const { t: tCommon } = useTranslation();
  const form = useForm<ConnectionStringValues>({
    resolver: zodResolver(connectionStringFormSchema),
    defaultValues: { connectionString: '' },
  });
  const failure = form.formState.errors.root?.server?.message;

  // However the dialog closes, a failed attempt must not leave the string in the mutation's variables.
  const { reset } = setServer;
  useEffect(() => reset, [reset]);

  const submit = form.handleSubmit(async (values) => {
    form.clearErrors('root');
    try {
      await setServer.mutateAsync(values);
    } catch (error) {
      if (isStepUpCancelled(error)) return;
      if (!applyServerErrors(form, error) || form.formState.errors.root?.server) {
        form.setError('root.server', { type: 'server', message: getErrorMessage(error) });
      }
      return;
    }
    // The string is a secret: drop it from the form and from the mutation's variables once saved.
    form.reset();
    setServer.reset();
    notify.success(t('server.saved'));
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
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{t('server.description')}</DialogDescription>
        </DialogHeader>
        <FormField
          control={form.control}
          name="connectionString"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('server.connectionString')}</FormLabel>
              <FormControl>
                <Input type="password" autoComplete="off" spellCheck={false} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        {failure ? (
          <p role="alert" className="text-sm text-destructive">
            {failure}
          </p>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={setServer.isPending} onClick={onClose}>
            {tCommon('actions.cancel')}
          </Button>
          <Button type="submit" disabled={setServer.isPending}>
            {setServer.isPending ? tCommon('widgets.pending') : t('server.submit')}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}
