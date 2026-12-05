/**
 * The Turnkey sub-organization a session holds, or undefined when it holds none.
 *
 * Sign-in used to store the DIMO user ID in its place when the accounts lookup
 * failed, and sessions last 7 days: that ID names no sub-organization, so it
 * reads as none, and the passkey features ask the person to sign in again.
 */
export const sessionSubOrganizationId = (session: { userId: string; subOrganizationId?: string }): string | undefined =>
  session.subOrganizationId && session.subOrganizationId !== session.userId
    ? session.subOrganizationId
    : undefined;
