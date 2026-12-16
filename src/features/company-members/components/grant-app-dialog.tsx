import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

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
import { Label } from '@/components/ui/label';
import { getErrorMessage, isStepUpCancelled } from '@/core/api';
import { notify } from '@/core/notify';
import type { CompanyApp } from '@/features/company-devices';
import { formatDate, formatISODate } from '@/lib/format';

import { useGrant } from '../api/member';
import type { MemberGrant } from '../types';

export interface GrantAppDialogProps {
  companyId: string;
  memberId: string;
  app: CompanyApp;
  /** The member's current grant of this app, if any. */
  current?: MemberGrant | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** "2026-12-31" as a local date. `new Date('2026-12-31')` would be UTC midnight, a day early west of UTC. */
function localDate(day: string | null | undefined): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(day ?? '');
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : undefined;
}

/**
 * Grants a member some modules of an app, or replaces the grant they have, with an optional end date.
 * A refusal (no seat left, a module not subscribed) stays in the dialog with the choices kept.
 */
export function GrantAppDialog({
  companyId,
  memberId,
  app,
  current,
  open,
  onOpenChange,
}: GrantAppDialogProps) {
  const { t } = useTranslation('companyMembers');
  const { t: tCommon } = useTranslation();
  const { grant } = useGrant(companyId, memberId);
  const idPrefix = useId();
  const modules = app.modules
    .filter((module) => module.isActive)
    .toSorted((a, b) => a.sortOrder - b.sortOrder);
  // Only what the dialog shows: a module that is no longer active is dropped, not sent hidden.
  const [selected, setSelected] = useState<string[]>(() =>
    (current?.modules ?? [])
      .map((module) => module.id)
      .filter((id) => modules.some((module) => module.id === id)),
  );
  const chosen = selected.filter((id) => modules.some((module) => module.id === id));
  const [expiry, setExpiry] = useState<Date | undefined>(() => localDate(current?.expiryDate));
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string>();

  const expiryDay = expiry ? formatISODate(expiry) : null;
  const unchangedExpiry = expiryDay !== null && expiryDay === current?.expiryDate?.slice(0, 10);
  let expiryError: string | undefined;
  if (expiryDay !== null && !unchangedExpiry) {
    if (expiryDay < formatISODate(new Date())) expiryError = t('grant.expiryPast');
    else if (app.expiryDate && expiryDay > app.expiryDate.slice(0, 10))
      expiryError = t('grant.expiryAfterSubscription', { date: formatDate(app.expiryDate) });
  }
  const [showModuleError, setShowModuleError] = useState(false);
  const moduleError =
    showModuleError && chosen.length === 0 ? t('grant.modulesRequired') : undefined;

  const seats =
    app.maxUsers === null
      ? t('grant.seatsUnlimited', { used: app.seatsUsed })
      : t('grant.seats', { used: app.seatsUsed, max: app.maxUsers });
  // A warning only: submit stays enabled and the API decides.
  const full = !current && app.maxUsers !== null && app.seatsUsed >= app.maxUsers;

  const submit = async () => {
    setFailure(undefined);
    if (chosen.length === 0) {
      setShowModuleError(true);
      return;
    }
    if (expiryError) return;
    setPending(true);
    try {
      await grant(app.id, chosen, expiryDay);
    } catch (error) {
      setPending(false);
      if (!isStepUpCancelled(error)) setFailure(getErrorMessage(error));
      return;
    }
    setPending(false);
    notify.success(t('grant.done', { app: app.appName }));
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
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {t(current ? 'grant.titleEdit' : 'grant.title', { app: app.appName })}
            </DialogTitle>
            <DialogDescription>
              <span className="block">{full ? `${seats} · ${t('apps.noSeatsLeft')}` : seats}</span>
              {current ? null : <span className="block">{t('grant.takesSeat')}</span>}
            </DialogDescription>
          </DialogHeader>
          <fieldset className="grid gap-3">
            <legend className="text-sm font-medium">{t('grant.modules')}</legend>
            {modules.map((module) => {
              const id = `${idPrefix}-${module.id}`;
              return (
                <div key={module.id} className="flex items-center gap-2">
                  <Checkbox
                    id={id}
                    checked={selected.includes(module.id)}
                    onCheckedChange={(checked) => {
                      setSelected((previous) =>
                        checked === true
                          ? [...previous, module.id]
                          : previous.filter((value) => value !== module.id),
                      );
                    }}
                  />
                  <Label htmlFor={id} className="font-normal">
                    {module.name}
                  </Label>
                </div>
              );
            })}
            {moduleError && (
              <p role="alert" className="text-sm text-destructive">
                {moduleError}
              </p>
            )}
          </fieldset>
          <div className="grid gap-2">
            <Label htmlFor={`${idPrefix}-expiry`}>{t('grant.expiry')}</Label>
            <div className="flex gap-2">
              <DatePicker
                id={`${idPrefix}-expiry`}
                value={expiry}
                placeholder={t('grant.noExpiry')}
                onChange={setExpiry}
              />
              {expiry && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setExpiry(undefined);
                  }}
                >
                  {t('grant.clearExpiry')}
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">{t('grant.expiryHelp')}</p>
            {expiryError && (
              <p role="alert" className="text-sm text-destructive">
                {expiryError}
              </p>
            )}
          </div>
          {failure && (
            <p role="alert" className="text-sm text-destructive">
              {failure}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => {
                onOpenChange(false);
              }}
            >
              {tCommon('actions.cancel')}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? tCommon('widgets.pending') : t(current ? 'grant.save' : 'grant.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
