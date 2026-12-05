import { sessionSubOrganizationId } from './sessionSubOrganization';

describe('sessionSubOrganizationId', () => {
  it('returns the session\'s sub-organization', () => {
    expect(sessionSubOrganizationId({ userId: 'dimo-user-1', subOrganizationId: 'sub-org-1' })).toBe('sub-org-1');
  });

  it('returns undefined for a session with none', () => {
    expect(sessionSubOrganizationId({ userId: 'dimo-user-1' })).toBeUndefined();
    expect(sessionSubOrganizationId({ userId: 'dimo-user-1', subOrganizationId: '' })).toBeUndefined();
  });

  // Sign-in used to store the DIMO user ID when the accounts lookup failed, and
  // sessions last 7 days. That ID names no sub-organization.
  it('reads a sub-organization that is the DIMO user ID as none', () => {
    expect(sessionSubOrganizationId({ userId: 'dimo-user-1', subOrganizationId: 'dimo-user-1' })).toBeUndefined();
  });
});
