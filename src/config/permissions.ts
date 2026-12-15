/**
 * Every permission the frontend checks: the API's own codes (`<module>.<resource>.<action>`). The server
 * is the real authority: these only decide what the UI shows. Add a code here when the API adds one.
 */
export const PERMISSIONS = [
  'auth.user.view',
  'auth.user.create',
  'auth.user.lock',
  'auth.user.reset_password',
  'auth.user.revoke_sessions',
  'auth.user.reset_mfa',
  'auth.user.assign_roles',
  'auth.role.view',
  'auth.role.manage',
  'auth.permission.view',
  'auth.audit.view',
  'cloudverify.company.view',
  'cloudverify.company.manage',
  'cloudverify.server.manage',
  'cloudverify.catalog.manage',
  'cloudverify.subscription.manage',
  'cloudverify.member.manage',
  'cloudverify.service_client.manage',
  'files.files.view',
  'files.files.delete',
  'notifications.delivery.view',
  'notifications.delivery.retry',
  'audit.trails.view',
] as const;

export type Permission = (typeof PERMISSIONS)[number];
