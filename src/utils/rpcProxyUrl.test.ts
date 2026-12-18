import { isAllowedRpcUrl } from './rpcProxyUrl';

describe('isAllowedRpcUrl', () => {
  it('allows DIMO\'s RPC over https, with any path', () => {
    expect(isAllowedRpcUrl('https://rpc.dimo.org')).toBe(true);
    expect(isAllowedRpcUrl('https://rpc.dimo.org/polygon')).toBe(true);
  });

  it.each([
    ['http, not https', 'http://rpc.dimo.org/'],
    ['another host', 'https://example.com/'],
    ['a host that only contains the name', 'https://rpc.dimo.org.example.com/'],
    ['a subdomain trick in the path', 'https://example.com/rpc.dimo.org'],
    ['credentials before the host', 'https://rpc.dimo.org@example.com/'],
    ['credentials on the allowed host', 'https://user:pass@rpc.dimo.org/'],
    ['an internal address', 'http://169.254.169.254/latest/meta-data/'],
    ['localhost', 'https://localhost:3000/'],
    ['not a URL', 'rpc.dimo.org'],
    ['not a string', 42],
  ])('refuses %s', (_name, value) => {
    expect(isAllowedRpcUrl(value)).toBe(false);
  });
});
