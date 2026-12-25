import { NextRequest } from 'next/server';
import { GET } from './route';

const mocks = vi.hoisted(() => ({
  fetchSubOrganizationId: vi.fn<(email: string) => Promise<string | undefined>>(),
  createSession: vi.fn(),
  verifyDimoJwt: vi.fn(),
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock('@/libs/GlobalAccounts', () => ({ fetchSubOrganizationId: mocks.fetchSubOrganizationId }));
vi.mock('@/libs/Session', () => ({ createSession: mocks.createSession }));
vi.mock('@/utils/verifyDimoJwt', () => ({ verifyDimoJwt: mocks.verifyDimoJwt }));
vi.mock('@/libs/Logger', () => ({ logger: mocks.logger }));

const DIMO_USER_ID = 'dimo-user-1';

const profile = {
  id: DIMO_USER_ID,
  email: { address: 'person@example.com', confirmedAt: '2026-01-01T00:00:00Z' },
  wallet: { address: '0x1111111111111111111111111111111111111111' },
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

const signIn = () => GET(new NextRequest('https://app.example.com/api/auth/dimo/callback?token=dimo-token'));

const storedSession = () => {
  expect(mocks.createSession).toHaveBeenCalledTimes(1);

  return mocks.createSession.mock.calls[0]![0];
};

describe('GET /api/auth/dimo/callback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('DIMO_JWKS_URL', 'https://auth.example.com/keys');
    vi.stubEnv('DIMO_JWT_ISSUER', 'https://auth.example.com');
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://app.example.com');
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(profile)));
    mocks.verifyDimoJwt.mockResolvedValue({ sub: 'subject' });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('stores the account\'s sub-organization in the session', async () => {
    mocks.fetchSubOrganizationId.mockResolvedValue('sub-org-1');

    await signIn();

    expect(mocks.fetchSubOrganizationId).toHaveBeenCalledWith('person@example.com');
    expect(storedSession().subOrganizationId).toBe('sub-org-1');
  });

  it('signs in with no sub-organization, never the DIMO user ID, when the lookup finds none', async () => {
    mocks.fetchSubOrganizationId.mockResolvedValue(undefined);

    const response = await signIn();

    expect(storedSession()).toMatchObject({ userId: DIMO_USER_ID, userEmail: 'person@example.com' });
    expect(storedSession().subOrganizationId).toBeUndefined();
    expect(response.headers.get('location')).toBe('https://app.example.com/dashboard');
  });

  // Login's Back button returns here with nothing.
  it('sends a visit with no parameters to the dashboard without logging an error', async () => {
    const response = await GET(new NextRequest('https://app.example.com/api/auth/dimo/callback'));

    expect(response.headers.get('location')).toBe('https://app.example.com/dashboard');
    expect(mocks.logger.error).not.toHaveBeenCalled();
    expect(mocks.createSession).not.toHaveBeenCalled();
    expect(response.cookies.getAll()).toEqual([]);
  });

  it.each(['?email=person%40example.com', '?token=', '?transactionHash=0xabc'])(
    'still calls %s, with no token, a failed sign-in',
    async (query) => {
      const response = await GET(new NextRequest(`https://app.example.com/api/auth/dimo/callback${query}`));

      expect(response.headers.get('location')).toBe('https://app.example.com/sign-in?error=missing_token');
      expect(mocks.logger.error).toHaveBeenCalledWith('Missing DIMO token');
      expect(mocks.createSession).not.toHaveBeenCalled();
    },
  );
});
