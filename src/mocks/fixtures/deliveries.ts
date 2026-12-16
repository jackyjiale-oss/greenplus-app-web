import type { DeliveryResponse } from '@/api/generated/model';

import { MOCK_USER_IDS } from './users';

/** A delivery as the mock keeps it; `expired` (past its expiry, so no retry) is never sent to the client. */
export type MockDelivery = DeliveryResponse & { expired: boolean };

/** The newest delivery; each older one is a minute earlier. */
const NEWEST_MS = Date.UTC(2026, 11, 10, 10, 0, 0);
const COUNT = 25;

const TYPE_CODES = ['auth.email_confirmation', 'auth.password_reset', 'auth.new_sign_in'] as const;
const RECIPIENTS = [MOCK_USER_IDS.user, MOCK_USER_IDS.companyadmin, MOCK_USER_IDS.staff] as const;
/** The item at `index`, wrapping round. */
const cycle = <T>(items: readonly [T, ...T[]], index: number): T =>
  items[index % items.length] ?? items[0];

const LAST_ERROR = 'SMTP 550 5.1.1 The email account that you tried to reach does not exist.';

/**
 * 25 deliveries, newest first. Index 0 is a dead letter that can be retried and index 1 a dead letter past its
 * expiry; every fifth one after that is Pending and the rest are Sent. Even indexes go by email, odd ones in-app.
 */
export const initialDeliveries = (): MockDelivery[] =>
  Array.from({ length: COUNT }, (_, index): MockDelivery => {
    const createdAt = new Date(NEWEST_MS - index * 60_000).toISOString();
    const channel = index % 2 === 0 ? 'Email' : 'InApp';
    const base = {
      id: `delivery-${String(index + 1).padStart(2, '0')}`,
      notificationId: `notification-${String(index + 1).padStart(2, '0')}`,
      typeCode: cycle(TYPE_CODES, index),
      recipientUserId: cycle(RECIPIENTS, index),
      channel,
      destination: channel === 'Email' ? 'a****@example.com' : null,
      createdAt,
      providerMessageId: null,
      expired: false,
    } as const;
    if (index <= 1) {
      return {
        ...base,
        id: index === 0 ? 'delivery-dead-1' : 'delivery-dead-expired',
        status: 'DeadLettered',
        attemptCount: 5,
        nextAttemptAt: null,
        lastError: LAST_ERROR,
        sentAt: null,
        deadLetteredAt: new Date(Date.parse(createdAt) + 3_600_000).toISOString(),
        expired: index === 1,
      };
    }
    if (index % 5 === 0) {
      return {
        ...base,
        status: 'Pending',
        attemptCount: 0,
        nextAttemptAt: new Date(Date.parse(createdAt) + 30_000).toISOString(),
        lastError: null,
        sentAt: null,
        deadLetteredAt: null,
      };
    }
    return {
      ...base,
      status: 'Sent',
      attemptCount: 1,
      nextAttemptAt: null,
      lastError: null,
      sentAt: new Date(Date.parse(createdAt) + 5_000).toISOString(),
      deadLetteredAt: null,
    };
  });
