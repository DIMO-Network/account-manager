import { NextRequest } from 'next/server';
import { POST } from './route';

const RPC_BODY = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_chainId', params: [] });

const call = (payload: unknown) =>
  POST(new NextRequest('https://app.example.com/api/rpc', { method: 'POST', body: JSON.stringify(payload) }));

describe('POST /api/rpc', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('forwards a JSON-RPC call to DIMO\'s RPC without following redirects', async () => {
    fetchMock.mockResolvedValue(Response.json({ jsonrpc: '2.0', id: 1, result: '0x89' }));

    const res = await call({ url: 'https://rpc.dimo.org/polygon', requestBody: RPC_BODY });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ jsonrpc: '2.0', id: 1, result: '0x89' });
    expect(fetchMock).toHaveBeenCalledWith('https://rpc.dimo.org/polygon', expect.objectContaining({
      method: 'POST',
      body: RPC_BODY,
      redirect: 'manual',
    }));
  });

  it.each([
    'https://example.com/',
    'http://169.254.169.254/latest/meta-data/',
    'https://rpc.dimo.org.example.com/',
    'https://rpc.dimo.org@example.com/',
  ])('refuses to forward to %s', async (url) => {
    const res = await call({ url, requestBody: RPC_BODY });

    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers 502 when DIMO\'s RPC redirects, rather than following it', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/' } }));

    const res = await call({ url: 'https://rpc.dimo.org/', requestBody: RPC_BODY });

    expect(res.status).toBe(502);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
