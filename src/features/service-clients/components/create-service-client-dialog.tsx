import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { FormError } from '@/components/feedback';
import { Button } from '@/components/ui/button';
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
import { getErrorMessage, isAppError, isStepUpCancelled, showSaveError } from '@/core/api';

import type { useCreateServiceClient } from '../api/service-clients';
import {
  createServiceClientFormSchema,
  type CreateServiceClientValues,
} from '../schemas/service-client';

const CLIENT_ID_TAKEN = 'cloudverify.service_client_id_taken';

const EMPTY: CreateServiceClientValues = { clientId: '', name: '' };

type Create = ReturnType<typeof useCreateServiceClient>;

export interface CreateServiceClientDialogProps {
  /** The page owns the mutation, because its result (the secret) outlives this dialog. */
  create: Create;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Adds a client. A refusal stays in the dialog with what was typed; success hands over to the secret. */
export function CreateServiceClientDialog({
  create,
  open,
  onOpenChange,
}: CreateServiceClientDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!create.isPending) onOpenChange(next);
      }}
    >
      <DialogContent>
        {/* Mounted only while open, so each opening starts empty. */}
        <CreateForm
          create={create}
          onClose={() => {
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function CreateForm({ create, onClose }: { create: Create; onClose: () => void }) {
  const { t } = useTranslation('serviceClients');
  const { t: tCommon } = useTranslation();
  const form = useForm<CreateServiceClientValues>({
    resolver: zodResolver(createServiceClientFormSchema),
    defaultValues: EMPTY,
  });
  const failure = form.formState.errors.root?.server?.message;

  const submit = form.handleSubmit(async (values) => {
    form.clearErrors('root');
    try {
      await create.mutateAsync(values);
    } catch (error) {
      if (isStepUpCancelled(error)) return;
      if (isAppError(error) && error.code === CLIENT_ID_TAKEN) {
        form.setError(
          'clientId',
          { type: 'server', message: getErrorMessage(error) },
          { shouldFocus: true },
        );
        return;
      }
      showSaveError(form, error);
      return;
    }
    // The secret is now the page's to show; this form closes.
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
          <DialogTitle>{t('create.title')}</DialogTitle>
          <DialogDescription>{t('create.description')}</DialogDescription>
        </DialogHeader>
        <FormField
          control={form.control}
          name="clientId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('fields.clientId')}</FormLabel>
              <FormControl>
                <Input autoComplete="off" spellCheck={false} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('fields.name')}</FormLabel>
              <FormControl>
                <Input autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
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
