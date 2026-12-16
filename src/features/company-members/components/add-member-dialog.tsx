import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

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
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { applyServerErrors, getErrorMessage, isStepUpCancelled } from '@/core/api';
import { notify } from '@/core/notify';

import { useAddMember } from '../api/members';
import {
  ADD_MEMBER_LIMITS,
  addMemberFormSchema,
  type AddMemberFormValues,
} from '../schemas/company-member';
import type { MemberLinks } from '../types';

export interface AddMemberDialogProps {
  companyId: string;
  links: MemberLinks;
  /** Offer the Type choice: a company admin may be added. */
  canManageAdmins: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** App user first: it is the default. */
const MEMBER_TYPES_ORDER = ['AppUser', 'CompanyAdmin'] as const;

const EMPTY: AddMemberFormValues = {
  email: '',
  displayName: '',
  employeeCode: '',
  memberType: 'AppUser',
};

/** Adds a member to the company. A refusal stays in the dialog with what was typed. */
export function AddMemberDialog({
  companyId,
  links,
  canManageAdmins,
  open,
  onOpenChange,
}: AddMemberDialogProps) {
  const { t } = useTranslation('companyMembers');
  const { t: tCommon } = useTranslation();
  const navigate = useNavigate();
  const add = useAddMember(companyId);
  const form = useForm<AddMemberFormValues>({
    resolver: zodResolver(addMemberFormSchema),
    defaultValues: EMPTY,
  });
  const { isSubmitting } = form.formState;
  const memberType = form.watch('memberType');
  const failure = form.formState.errors.root?.server?.message;

  useEffect(() => {
    if (!open) {
      form.reset(EMPTY);
    }
  }, [open, form]);

  const submit = form.handleSubmit(
    async ({ email, displayName, employeeCode, memberType: type }) => {
      form.clearErrors('root');
      let created: { id: string };
      try {
        created = await add.mutateAsync({
          email,
          displayName,
          employeeCode: employeeCode || null,
          memberType: canManageAdmins ? type : 'AppUser',
        });
      } catch (error) {
        if (isStepUpCancelled(error)) return;
        if (!applyServerErrors(form, error)) {
          form.setError('root.server', { type: 'server', message: getErrorMessage(error) });
        }
        return;
      }
      form.reset(EMPTY);
      notify.success(t('add.done'));
      onOpenChange(false);
      void navigate(links.member(created.id));
    },
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isSubmitting) onOpenChange(next);
      }}
    >
      <DialogContent>
        <Form {...form}>
          <form
            noValidate
            onSubmit={(event) => {
              void submit(event);
            }}
            className="grid gap-4"
          >
            <DialogHeader>
              <DialogTitle>{t('add.title')}</DialogTitle>
              <DialogDescription>
                {canManageAdmins && memberType === 'CompanyAdmin'
                  ? t('add.descriptionAdmin')
                  : t('add.description')}
              </DialogDescription>
            </DialogHeader>
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('add.email')}</FormLabel>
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
                  <FormLabel>{t('add.displayName')}</FormLabel>
                  <FormControl>
                    <Input
                      maxLength={ADD_MEMBER_LIMITS.displayName}
                      autoComplete="off"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="employeeCode"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('add.employeeCode')}</FormLabel>
                  <FormControl>
                    <Input
                      maxLength={ADD_MEMBER_LIMITS.employeeCode}
                      autoComplete="off"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {canManageAdmins && (
              <FormField
                control={form.control}
                name="memberType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel id="add-member-type-label">{t('add.type.label')}</FormLabel>
                    <FormControl>
                      <RadioGroup
                        aria-labelledby="add-member-type-label"
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        {MEMBER_TYPES_ORDER.map((value) => (
                          <div key={value} className="flex items-center gap-2">
                            <RadioGroupItem value={value} id={`add-member-type-${value}`} />
                            <Label htmlFor={`add-member-type-${value}`}>
                              {t(`add.type.${value}`)}
                            </Label>
                          </div>
                        ))}
                      </RadioGroup>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            {failure && (
              <p role="alert" className="text-sm text-destructive">
                {failure}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => {
                  onOpenChange(false);
                }}
              >
                {tCommon('actions.cancel')}
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? tCommon('widgets.pending') : t('add.submit')}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
