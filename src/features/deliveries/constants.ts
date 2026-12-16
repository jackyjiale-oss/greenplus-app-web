/** The API's `DeliveryStatus` names; the list's `status` filter accepts only this exact spelling. */
export const DELIVERY_STATUSES = ['Pending', 'Sent', 'DeadLettered', 'Expired'] as const;

/** The channels the list's `channel` filter accepts (`Push` and `Sms` are not in use yet). */
export const DELIVERY_CHANNELS = ['Email', 'InApp'] as const;
