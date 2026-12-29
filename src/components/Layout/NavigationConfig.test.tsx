import { createAuthNavigation } from './NavigationConfig';

// Both pull in next-intl's router, which vitest can't resolve, and neither matters here.
vi.mock('@/components/auth/SignOutButton', () => ({ SignOutButton: () => null }));
vi.mock('@/components/LocaleSwitcher', () => ({ LocaleSwitcher: () => null }));

const translations = {
  dashboard_link: 'Dashboard',
  delegate_link: 'Delegate',
  payment_methods_link: 'Payment Methods',
  parking_link: 'Parking',
  phone_number_link: 'Phone number',
  recovery_link: 'Recovery',
  transactions_link: 'Transactions',
  user_profile_link: 'Account',
  sign_out: 'Sign out',
  subscriptions_link: 'Subscriptions',
};

const phoneItem = (phoneNumberUrl?: string | null) =>
  createAuthNavigation(translations, { phoneNumberUrl }).find(item => item.label === 'Phone number');

describe('createAuthNavigation', () => {
  it('links out to the phone number page', () => {
    expect(phoneItem('https://login.dimo.org/?entryState=PHONE_NUMBER')).toMatchObject({
      link: 'https://login.dimo.org/?entryState=PHONE_NUMBER',
      external: true,
      section: 'main',
    });
  });

  it('has no phone number item without the page\'s address', () => {
    expect(phoneItem(null)).toBeUndefined();
    expect(phoneItem()).toBeUndefined();
  });
});
