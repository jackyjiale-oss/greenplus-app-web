import { z } from 'zod';

import { i18n } from '@/core/i18n';

/** One gateway route of an app (`GET /admin/cloud-verify/apps/{id}/routes`). The API may send numbers as digit strings. */
export const appRouteSchema = z.looseObject({
  pathPrefix: z.string(),
  moduleId: z.string().nullable(),
  moduleCode: z.string().nullable(),
  timeoutSeconds: z.coerce.number().nullable(),
  maxBodyKb: z.coerce.number().nullable(),
  isActive: z.boolean(),
});

export const appRoutesResponseSchema = z.looseObject({ routes: z.array(appRouteSchema) });

/** The longest a gateway call may run, in seconds. */
export const MAX_TIMEOUT_SECONDS = 300;

/** The select's value for "Any module" (an empty value is not allowed in a select item). */
export const ANY_MODULE = '__any__';

const WHOLE_NUMBER = /^\d+$/;

/** An optional whole number of at least `min` and at most `max`, typed in a text box. */
const limitField = (min: number, max: number, message: () => string) =>
  z
    .string()
    .trim()
    .refine(
      (value) => value === '' || (WHOLE_NUMBER.test(value) && +value >= min && +value <= max),
      {
        error: message,
      },
    );

const routeRowSchema = z.object({
  pathPrefix: z
    .string()
    .trim()
    .min(1)
    .refine((value) => !value.startsWith('/'), {
      error: () => i18n.t('catalogue:routes.validation.leadingSlash'),
    }),
  moduleId: z.string(),
  timeoutSeconds: limitField(1, MAX_TIMEOUT_SECONDS, () =>
    i18n.t('catalogue:routes.validation.timeout', { max: MAX_TIMEOUT_SECONDS }),
  ),
  maxBodyKb: limitField(1, Number.MAX_SAFE_INTEGER, () =>
    i18n.t('catalogue:routes.validation.maxBody'),
  ),
  isActive: z.boolean(),
});

/** The table as the form holds it. A prefix listed twice (exactly) marks every row that repeats one. */
export const routesFormSchema = z
  .object({ routes: z.array(routeRowSchema) })
  .superRefine(({ routes }, context) => {
    const counts = new Map<string, number>();
    for (const route of routes)
      counts.set(route.pathPrefix, (counts.get(route.pathPrefix) ?? 0) + 1);
    routes.forEach((route, index) => {
      if ((counts.get(route.pathPrefix) ?? 0) > 1) {
        context.addIssue({
          code: 'custom',
          path: ['routes', index, 'pathPrefix'],
          message: i18n.t('catalogue:routes.validation.duplicate'),
        });
      }
    });
  });
export type RoutesFormValues = z.infer<typeof routesFormSchema>;
