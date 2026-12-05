import { fetchSubOrganizationId } from './GlobalAccounts';

const logger = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn() }));

vi.mock('@/libs/Logger', () => ({ logger }));

const fetchMock = vi.fn<typeof fetch>();

const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });

const v2Error = (code: string, message: string) => ({ error: { code, message } });

const requested = () => {
  expect(fetchMock).toHaveBeenCalledTimes(1);

  const [input, init] = fetchMock.mock.calls[0]!;

  return { url: new URL(String(input)), init, headers: new Headers(init?.headers) };
};

describe('fetchSubOrganizationId', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('looks the email up at the v2 server route with no Authorization header', async () => {
    fetchMock.mockResolvedValue(json({
      subOrganizationId: 'sub-org-1',
      isDeployed: true,
      hasPasskey: true,
      hasPhone: false,
      emailVerified: true,
      providedSignerAddress: null,
      authenticators: [],
    }, 200));

    await expect(fetchSubOrganizationId('person@example.com')).resolves.toBe('sub-org-1');

    const { url, init, headers } = requested();

    expect(url.origin).toBe('https://accounts.dimo.org');
    expect(url.pathname).toBe('/api/v2/server/accounts');
    expect(url.searchParams.get('email')).toBe('person@example.com');
    expect(init?.method ?? 'GET').toBe('GET');
    expect(headers.has('Authorization')).toBe(false);
    expect(headers.get('Accept')).toBe('application/json');
  });

  it('url-encodes the email so a plus address survives the query string', async () => {
    fetchMock.mockResolvedValue(json({ subOrganizationId: 'sub-org-2' }, 200));

    await fetchSubOrganizationId('first+tag@example.com');

    const { url } = requested();

    expect(url.search).toBe('?email=first%2Btag%40example.com');
    expect(url.searchParams.get('email')).toBe('first+tag@example.com');
  });

  it('returns undefined when the accounts service has no account (404 not_found)', async () => {
    fetchMock.mockResolvedValue(json(v2Error('not_found', 'account not found'), 404));

    await expect(fetchSubOrganizationId('nobody@example.com')).resolves.toBeUndefined();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith(
      { status: 404, code: 'not_found' },
      'No Global Accounts account for this email',
    );
  });

  it('fails fast on 429 without retrying', async () => {
    fetchMock.mockResolvedValue(json(v2Error('rate_limited', 'too many requests'), 429, { 'Retry-After': '30' }));

    await expect(fetchSubOrganizationId('person@example.com')).resolves.toBeUndefined();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(
      { status: 429, code: 'rate_limited', retryAfter: '30' },
      'Global Accounts API rate limited the lookup; not retrying',
    );
  });

  it('returns undefined on other errors, including a body that is not JSON', async () => {
    fetchMock.mockResolvedValue(new Response('Bad Gateway', { status: 502 }));

    await expect(fetchSubOrganizationId('person@example.com')).resolves.toBeUndefined();

    expect(logger.warn).toHaveBeenCalledWith(
      { status: 502, code: undefined },
      'Failed to fetch subOrganizationId from Global Accounts API',
    );
  });

  it('returns undefined when the request itself fails', async () => {
    const error = new TypeError('fetch failed');
    fetchMock.mockRejectedValue(error);

    await expect(fetchSubOrganizationId('person@example.com')).resolves.toBeUndefined();

    expect(logger.warn).toHaveBeenCalledWith(
      { error },
      'Error fetching subOrganizationId from Global Accounts API',
    );
  });
});
