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
 * The DIMO mobile app's client. The app opens account-manager pages
 * (Manage subscription, Parking Assist) through /api/dimo-auth with the
 * person's own ID token, which dex issues to this client.
 */
const DIMO_MOBILE_CLIENT_ID = 'dimo-driver';

/**
 * The audiences a token may carry: this app's Login with DIMO client ID (its
 * developer license) and the DIMO mobile app's client. DIMO's auth server signs
 * every app's tokens with the same keys and issuer, so without this check a
 * token issued to any other app the person signed in to would open an
 * account-manager session as them.
 */
function getAudiences(): string[] {
  const clientId = process.env.NEXT_PUBLIC_DIMO_CLIENT_ID?.trim();
  if (!clientId) {
    throw new Error('NEXT_PUBLIC_DIMO_CLIENT_ID environment variable is not set');
  }
  return [clientId, DIMO_MOBILE_CLIENT_ID];
}

/**
 * Whether the token's `aud` names one of `allowed`. Client IDs that are
 * addresses may arrive checksummed or lowercase, so they compare
 * case-insensitively.
 */
export function hasAudience(payload: JWTPayload, allowed: string | string[]): boolean {
  const aud = payload.aud;
  const audiences = Array.isArray(aud) ? aud : typeof aud === 'string' ? [aud] : [];
  const expected = new Set([allowed].flat().map(a => a.toLowerCase()));
  return audiences.some(a => typeof a === 'string' && expected.has(a.toLowerCase()));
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
    const AUDIENCES = getAudiences();

    const { payload } = await jwtVerify(token, JWKS, {
      algorithms: ['RS256'],
      issuer: ISSUER,
    });
    if (!payload) {
      throw new Error('No payload in JWT');
    }
    if (!hasAudience(payload, AUDIENCES)) {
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
