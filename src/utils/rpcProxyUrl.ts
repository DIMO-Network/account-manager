/**
 * The RPC URLs the app's /api/rpc route forwards to: DIMO's RPC only, over https. Forwarding to any
 * URL a caller names would let anyone use the server to reach any address, internal ones included.
 */
const ALLOWED_RPC_HOSTS = new Set(['rpc.dimo.org']);

/**
 * Gas URLs (rpc.dimo.org/v1/gas/<key>/...) carry the app's gas key and are limited per user IP, so
 * the browser calls them directly (the RPC proxy allows any origin) instead of through /api/rpc,
 * which would log the key and send every user's requests from one server IP.
 */
const isGasPath = (pathname: string): boolean => {
  let path = pathname;
  try {
    path = decodeURIComponent(pathname); // the proxy routes on the decoded path
  } catch {
    return true; // not a path the proxy would route; refuse it
  }
  return path.replace(/\/{2,}/g, '/').toLowerCase().startsWith('/v1/gas/');
};

export const isAllowedRpcUrl = (value: unknown): value is string => {
  if (typeof value !== 'string') {
    return false;
  }
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:'
      && ALLOWED_RPC_HOSTS.has(url.hostname)
      && !url.username
      && !url.password
      && !isGasPath(url.pathname)
    );
  } catch {
    return false;
  }
};
