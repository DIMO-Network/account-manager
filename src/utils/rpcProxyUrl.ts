/**
 * The RPC URLs the app's /api/rpc route forwards to: DIMO's RPC only, over https. Forwarding to any
 * URL a caller names would let anyone use the server to reach any address, internal ones included.
 */
const ALLOWED_RPC_HOSTS = new Set(['rpc.dimo.org']);

export const isAllowedRpcUrl = (value: unknown): value is string => {
  if (typeof value !== 'string') {
    return false;
  }
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && ALLOWED_RPC_HOSTS.has(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
};
