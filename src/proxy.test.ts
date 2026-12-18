import { NextRequest } from 'next/server';
import proxy from './proxy';

const mocks = vi.hoisted(() => ({ isAuthenticated: vi.fn() }));

vi.mock('@/libs/MiddlewareAuth', () => ({
  isAuthenticated: mocks.isAuthenticated,
  redirectToSignIn: vi.fn(),
}));
vi.mock('@/libs/Arcjet', () => ({ default: { withRule: () => ({ protect: vi.fn() }) } }));
vi.mock('next-intl/middleware', () => ({ default: () => vi.fn() }));

const post = (path: string) =>
  proxy(new NextRequest(`https://app.example.com${path}`, { method: 'POST' }), {} as never);

describe('proxy: the RPC route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('ARCJET_KEY', '');
  });

  it('refuses /api/rpc without a session', async () => {
    mocks.isAuthenticated.mockResolvedValue(false);

    const res = await post('/api/rpc');

    expect(res.status).toBe(401);
  });

  it('lets a signed-in user through to /api/rpc', async () => {
    mocks.isAuthenticated.mockResolvedValue(true);

    const res = await post('/api/rpc');

    expect(res.status).toBe(200);
    expect(res.headers.get('x-middleware-next')).toBe('1');
  });

  it('leaves other public API routes alone', async () => {
    const res = await post('/api/rpcx');

    expect(mocks.isAuthenticated).not.toHaveBeenCalled();
    expect(res.headers.get('x-middleware-next')).toBe('1');
  });
});
