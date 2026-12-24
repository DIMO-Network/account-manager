import type { PhoneStatus } from './phoneNumberUrl';
import { accountsApiUrl, phoneNumberUrl, showsPhoneLink } from './phoneNumberUrl';

describe('phoneNumberUrl', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_PHONE_NUMBER_PAGE', 'on');
    vi.stubEnv('NEXT_PUBLIC_DIMO_CLIENT_ID', '0xabc');
    vi.stubEnv('NEXT_PUBLIC_DIMO_REDIRECT_URI', 'https://account.dimo.org');
    vi.stubEnv('NEXT_PUBLIC_DIMO_ENV', 'production');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('opens Login\'s phone number page as this app', () => {
    expect(phoneNumberUrl()).toBe('https://login.dimo.org/?clientId=0xabc&redirectUri=https%3A%2F%2Faccount.dimo.org&entryState=PHONE_NUMBER');
    expect(accountsApiUrl()).toBe('https://accounts.dimo.org');
  });

  it('uses the development hosts in development', () => {
    vi.stubEnv('NEXT_PUBLIC_DIMO_ENV', 'development');

    expect(phoneNumberUrl()).toBe('https://login.dev.dimo.org/?clientId=0xabc&redirectUri=https%3A%2F%2Faccount.dimo.org&entryState=PHONE_NUMBER');
    expect(accountsApiUrl()).toBe('https://accounts.dev.dimo.org');
  });

  it.each([
    ['the page is not switched on', 'NEXT_PUBLIC_PHONE_NUMBER_PAGE', ''],
    ['the switch holds anything but on', 'NEXT_PUBLIC_PHONE_NUMBER_PAGE', 'true'],
    ['there is no client id', 'NEXT_PUBLIC_DIMO_CLIENT_ID', ''],
    ['there is no redirect URI', 'NEXT_PUBLIC_DIMO_REDIRECT_URI', ''],
  ])('is null when %s', (_name, variable, value) => {
    vi.stubEnv(variable, value);

    expect(phoneNumberUrl()).toBeNull();
  });
});

describe('showsPhoneLink', () => {
  it.each(['US', 'CA'])('shows the link in %s when phone sign-in is on', (country) => {
    expect(showsPhoneLink({ signIn: 'on', offers: false, country })).toBe(true);
  });

  it.each<[string, PhoneStatus | null]>([
    ['another country', { signIn: 'on', offers: false, country: 'MX' }],
    ['an unknown country', { signIn: 'on', offers: false, country: null }],
    ['staff mode', { signIn: 'staff', offers: true, country: 'US' }],
    ['switched off', { signIn: 'off', offers: true, country: 'US' }],
    ['an empty answer', {}],
    ['no answer', null],
  ])('hides it for %s', (_name, status) => {
    expect(showsPhoneLink(status)).toBe(false);
  });
});
