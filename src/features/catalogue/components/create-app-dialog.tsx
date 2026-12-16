import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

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
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { paths } from '@/config/paths';
import { getErrorMessage, isAppError, isStepUpCancelled, showSaveError } from '@/core/api';
import { notify } from '@/core/notify';

import { useCreateApp } from '../api/app';
import { createAppFormSchema, type CreateAppValues } from '../schemas/app';

const EMPTY: CreateAppValues = { code: '', name: '', description: '', sortOrder: '0' };

/** The refusals the API sends as a `code` with no field errors; they belong on the code field. */
const CODE_FIELD_REFUSALS = ['cloudverify.app_code_reserved', 'cloudverify.app_code_taken'];

type Create = ReturnType<typeof useCreateApp>;

export interface CreateAppDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Adds an app, then opens its page. A refusal stays in the dialog with what was typed. */
export function CreateAppDialog({ open, onOpenChange }: CreateAppDialogProps) {
  const create = useCreateApp();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!create.isPending) onOpenChange(next);
      }}
    >
      <DialogContent>
        {/* Mounted only while open, so each opening starts empty. */}
        <CreateAppForm
          create={create}
          onClose={() => {
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function CreateAppForm({ create, onClose }: { create: Create; onClose: () => void }) {
  const { t } = useTranslation('catalogue');
  const { t: tCommon } = useTranslation();
  const navigate = useNavigate();
  const form = useForm<CreateAppValues>({
    resolver: zodResolver(createAppFormSchema),
    defaultValues: EMPTY,
  });
  const failure = form.formState.errors.root?.server?.message;

  const submit = form.handleSubmit(async (values) => {
    form.clearErrors('root');
    let created: { id: string };
    try {
      created = await create.mutateAsync(values);
    } catch (error) {
      if (isStepUpCancelled(error)) return;
      if (isAppError(error) && CODE_FIELD_REFUSALS.includes(error.code)) {
        form.setError(
          'code',
          { type: 'server', message: getErrorMessage(error) },
          { shouldFocus: true },
        );
        return;
      }
      showSaveError(form, error);
      return;
    }
    notify.success(t('create.done'));
    onClose();
    void navigate(paths.console.catalogueApp(created.id));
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
          name="code"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('fields.code')}</FormLabel>
              <FormControl>
                <Input autoComplete="off" {...field} />
              </FormControl>
              <FormDescription>{t('create.codeHint')}</FormDescription>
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
        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('fields.description')}</FormLabel>
              <FormControl>
                <Textarea autoComplete="off" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="sortOrder"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('fields.sortOrder')}</FormLabel>
              <FormControl>
                <Input inputMode="numeric" autoComplete="off" {...field} />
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
