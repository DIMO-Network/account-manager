import { renderHook, waitFor } from '@testing-library/react';
import { usePhoneNumberUrl } from './usePhoneNumberUrl';

const URL_WHEN_SHOWN = 'https://login.dimo.org/?clientId=0xabc&redirectUri=https%3A%2F%2Faccount.dimo.org%2Fapi%2Fauth%2Fdimo%2Fcallback&entryState=PHONE_NUMBER';

const fetchMock = vi.fn<typeof fetch>();

const answer = (body: unknown, status = 200) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });

describe('usePhoneNumberUrl', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_PHONE_NUMBER_PAGE', 'on');
    vi.stubEnv('NEXT_PUBLIC_DIMO_CLIENT_ID', '0xabc');
    vi.stubEnv('NEXT_PUBLIC_DIMO_REDIRECT_URI', 'https://account.dimo.org/api/auth/dimo/callback');
    vi.stubEnv('NEXT_PUBLIC_DIMO_ENV', 'production');
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('gives the link once accounts says phone sign-in is open to this visitor', async () => {
    fetchMock.mockResolvedValue(answer({ signIn: 'on', offers: false, country: 'US' }));

    const { result } = renderHook(() => usePhoneNumberUrl(true, 'fr'));

    expect(result.current).toBeNull();

    await waitFor(() => expect(result.current).toBe(URL_WHEN_SHOWN));

    expect(fetchMock).toHaveBeenCalledWith('https://accounts.dimo.org/api/v2/phone-codes');
  });

  it('carries the site\'s language to Login', async () => {
    fetchMock.mockResolvedValue(answer({ signIn: 'on', offers: false, country: 'US' }));

    const { result } = renderHook(() => usePhoneNumberUrl(true, 'en'));

    await waitFor(() => expect(result.current).toBe(`${URL_WHEN_SHOWN}&language=en`));
  });

  it.each([
    ['elsewhere', () => Promise.resolve(answer({ signIn: 'on', offers: false, country: 'MX' }))],
    ['a network failure', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['a non-200', () => Promise.resolve(answer({ signIn: 'on', offers: false, country: 'US' }, 503))],
    ['bad JSON', () => Promise.resolve(answer('<html>'))],
  ])('gives no link and stays quiet on %s', async (_name, respond) => {
    const response = respond();
    fetchMock.mockReturnValue(response);

    const { result } = renderHook(() => usePhoneNumberUrl(true, 'fr'));
    await response.catch(() => {});
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(result.current).toBeNull();
  });

  it('does not ask accounts when the page is not switched on', () => {
    vi.stubEnv('NEXT_PUBLIC_PHONE_NUMBER_PAGE', '');

    const { result } = renderHook(() => usePhoneNumberUrl(true, 'fr'));

    expect(result.current).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not ask accounts for a menu that cannot hold the link', () => {
    const { result } = renderHook(() => usePhoneNumberUrl(false, 'fr'));

    expect(result.current).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
