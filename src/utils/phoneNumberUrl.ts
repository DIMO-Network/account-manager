/** What accounts' GET /api/v2/phone-codes answers. */
export type PhoneStatus = {
  signIn?: 'off' | 'staff' | 'on';
  offers?: boolean;
  country?: string | null;
};

/** What Login's `language` parameter takes, of the languages it has. */
const LOGIN_LANGUAGES = new Set(['en', 'ja', 'es', 'zh-Hans', 'zh-Hant']);

const isDevelopment = () => process.env.NEXT_PUBLIC_DIMO_ENV === 'development';

export const accountsApiUrl = (): string =>
  isDevelopment() ? 'https://accounts.dev.dimo.org' : 'https://accounts.dimo.org';

/**
 * Login's "Your phone number" page, opened as this app. Login only opens for a
 * known app, so people reach the page from here. Null until
 * NEXT_PUBLIC_PHONE_NUMBER_PAGE is 'on' (read at build time).
 */
export const phoneNumberUrl = (locale?: string): string | null => {
  const clientId = process.env.NEXT_PUBLIC_DIMO_CLIENT_ID;
  const redirectUri = process.env.NEXT_PUBLIC_DIMO_REDIRECT_URI;

  if (process.env.NEXT_PUBLIC_PHONE_NUMBER_PAGE !== 'on' || !clientId || !redirectUri) {
    return null;
  }

  const url = new URL(isDevelopment() ? 'https://login.dev.dimo.org' : 'https://login.dimo.org');
  url.search = new URLSearchParams({ clientId, redirectUri, entryState: 'PHONE_NUMBER' }).toString();

  // Without it Login goes by the browser's languages.
  if (locale && LOGIN_LANGUAGES.has(locale)) {
    url.searchParams.set('language', locale);
  }

  return url.toString();
};

/** Phone sign-in is for the US and Canada, and the link waits until it is open to everyone there. */
export const showsPhoneLink = (status: PhoneStatus | null): boolean =>
  status?.signIn === 'on' && (status.country === 'US' || status.country === 'CA');
