import { logger } from '@/libs/Logger';

export const GLOBAL_ACCOUNTS_API_URL = 'https://accounts.dimo.org';

/**
 * The account's Turnkey sub-organization ID for an email, from DIMO's accounts
 * service: GET /api/v2/server/accounts?email=, which replaced
 * GET /api/account/{email}.
 *
 * Sends no Authorization header. Without a token the lookup answers the basic
 * view, the same body /api/account/{email} answered; with one it answers the
 * extended view, which this app isn't allowed (401).
 *
 * Returns undefined, after logging why, when there is no account (404), the
 * lookup is rate limited (429, not retried so sign-in isn't held up) or it fails.
 */
export async function fetchSubOrganizationId(email: string): Promise<string | undefined> {
  const url = new URL('/api/v2/server/accounts', GLOBAL_ACCOUNTS_API_URL);
  url.searchParams.set('email', email);

  try {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
      },
    });

    if (response.ok) {
      const { subOrganizationId } = (await response.json()) as { subOrganizationId?: string };
      logger.info({ subOrganizationId }, 'Retrieved subOrganizationId from Global Accounts API');
      return subOrganizationId || undefined;
    }

    const code = await readErrorCode(response);
    if (response.status === 404) {
      logger.info({ status: response.status, code }, 'No Global Accounts account for this email');
    } else if (response.status === 429) {
      logger.warn(
        { status: response.status, code, retryAfter: response.headers.get('Retry-After') },
        'Global Accounts API rate limited the lookup; not retrying',
      );
    } else {
      logger.warn({ status: response.status, code }, 'Failed to fetch subOrganizationId from Global Accounts API');
    }
  } catch (error) {
    logger.warn({ error }, 'Error fetching subOrganizationId from Global Accounts API');
  }

  return undefined;
}

// The accounts service's errors are {"error": {"code", "message"}}.
async function readErrorCode(response: Response): Promise<string | undefined> {
  try {
    const body = (await response.json()) as { error?: { code?: unknown } };
    return typeof body.error?.code === 'string' ? body.error.code : undefined;
  } catch {
    return undefined;
  }
}
