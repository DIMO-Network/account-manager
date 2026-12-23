import type { JSONWebKeySet } from 'jose';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { hasAudience, verifyDimoJwt } from './verifyDimoJwt';

const keys = vi.hoisted(() => ({ jwks: undefined as JSONWebKeySet | undefined }));

// The remote key set is served from a local one, so tokens are really verified.
vi.mock('jose', async (importOriginal) => {
  const actual = await importOriginal<typeof import('jose')>();
  return {
    ...actual,
    createRemoteJWKSet: () => actual.createLocalJWKSet(keys.jwks!),
  };
});

const ISSUER = 'https://auth.dimo.zone';
const CLIENT_ID = '0xdbF8FFa8d44e7103B6ccD9c047CF2ED7280F119B';
const OTHER_APP = '0x1111111111111111111111111111111111111111';

let privateKey: CryptoKey;

beforeAll(async () => {
  const pair = await generateKeyPair('RS256');
  privateKey = pair.privateKey;
  keys.jwks = { keys: [{ ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'RS256' }] };
});

const sign = (claims: Record<string, unknown>, aud?: string | string[]) => {
  const jwt = new SignJWT({ ethereum_address: '0xabc', ...claims })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer(ISSUER)
    .setSubject('subject')
    .setIssuedAt()
    .setExpirationTime('1h');
  if (aud !== undefined) {
    jwt.setAudience(aud);
  }
  return jwt.sign(privateKey);
};

describe('verifyDimoJwt', () => {
  beforeEach(() => {
    vi.stubEnv('DIMO_JWKS_URL', 'https://auth.dimo.zone/keys');
    vi.stubEnv('DIMO_JWT_ISSUER', ISSUER);
    vi.stubEnv('NEXT_PUBLIC_DIMO_CLIENT_ID', CLIENT_ID);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('accepts a token issued to this app', async () => {
    const payload = await verifyDimoJwt(await sign({}, CLIENT_ID));

    expect(payload.sub).toBe('subject');
  });

  it('accepts this app in an audience list, in any letter case', async () => {
    await expect(verifyDimoJwt(await sign({}, [OTHER_APP, CLIENT_ID.toLowerCase()]))).resolves.toBeDefined();
  });

  it('accepts a token issued to the DIMO mobile app', async () => {
    await expect(verifyDimoJwt(await sign({}, 'dimo-driver'))).resolves.toBeDefined();
  });

  it('refuses a token issued to another app', async () => {
    await expect(verifyDimoJwt(await sign({}, OTHER_APP))).rejects.toThrow('not issued to this app');
  });

  it('refuses a token with no audience', async () => {
    await expect(verifyDimoJwt(await sign({}))).rejects.toThrow('not issued to this app');
  });

  it('refuses another issuer', async () => {
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setIssuer('https://evil.example')
      .setAudience(CLIENT_ID)
      .setExpirationTime('1h')
      .sign(privateKey);

    await expect(verifyDimoJwt(token)).rejects.toThrow('Invalid DIMO JWT');
  });

  it('fails closed when the client ID is not configured', async () => {
    vi.stubEnv('NEXT_PUBLIC_DIMO_CLIENT_ID', '');

    await expect(verifyDimoJwt(await sign({}, CLIENT_ID))).rejects.toThrow('NEXT_PUBLIC_DIMO_CLIENT_ID');
  });
});

describe('hasAudience', () => {
  it('ignores non-string entries', () => {
    expect(hasAudience({ aud: [1 as unknown as string] }, CLIENT_ID)).toBe(false);
  });
});
