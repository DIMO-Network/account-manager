import type { JWTPayload } from 'jose';
import { createRemoteJWKSet, jwtVerify } from 'jose';

function getJWKS() {
  const jwksUrl = process.env.DIMO_JWKS_URL;
  if (!jwksUrl) {
    throw new Error('DIMO_JWKS_URL environment variable is not set');
  }
  return createRemoteJWKSet(new URL(jwksUrl));
}

function getIssuer() {
  const issuer = process.env.DIMO_JWT_ISSUER;
  if (!issuer) {
    throw new Error('DIMO_JWT_ISSUER environment variable is not set');
  }
  return issuer;
}

/**
 * The audience a token must carry: this app's Login with DIMO client ID (its
 * developer license). DIMO's auth server signs every app's tokens with the same
 * keys and issuer, so without this check a token issued to any other app the
 * person signed in to would open an account-manager session as them.
 */
function getAudience() {
  const clientId = process.env.NEXT_PUBLIC_DIMO_CLIENT_ID?.trim();
  if (!clientId) {
    throw new Error('NEXT_PUBLIC_DIMO_CLIENT_ID environment variable is not set');
  }
  return clientId;
}

/**
 * Whether the token's `aud` names this app. Client IDs are addresses, which may
 * arrive checksummed or lowercase, so they compare case-insensitively.
 */
export function hasAudience(payload: JWTPayload, clientId: string): boolean {
  const aud = payload.aud;
  const audiences = Array.isArray(aud) ? aud : typeof aud === 'string' ? [aud] : [];
  const expected = clientId.toLowerCase();
  return audiences.some(a => typeof a === 'string' && a.toLowerCase() === expected);
}

export type DimoJwtPayload = JWTPayload & {
  email?: string;
  ethereum_address?: string;
  [key: string]: any;
};

export async function verifyDimoJwt(token: string): Promise<DimoJwtPayload> {
  try {
    const JWKS = getJWKS();
    const ISSUER = getIssuer();
    const AUDIENCE = getAudience();

    const { payload } = await jwtVerify(token, JWKS, {
      algorithms: ['RS256'],
      issuer: ISSUER,
    });
    if (!payload) {
      throw new Error('No payload in JWT');
    }
    if (!hasAudience(payload, AUDIENCE)) {
      throw new Error('Token was not issued to this app');
    }
    if (payload.exp && payload.exp * 1000 < Date.now()) {
      throw new Error('Token has expired');
    }
    return payload as DimoJwtPayload;
  } catch (err) {
    throw new Error(`Invalid DIMO JWT: ${err instanceof Error ? err.message : String(err)}`);
  }
}
