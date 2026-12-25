'use client';

import { useEffect, useState } from 'react';
import { accountsApiUrl, phoneNumberUrl, showsPhoneLink } from '@/utils/phoneNumberUrl';

/**
 * The phone number page's address, or null when this visitor shouldn't see the
 * link. accounts is asked from the browser because it goes by the caller's
 * country. A failure means no link, with nothing shown or logged.
 */
export function usePhoneNumberUrl(enabled: boolean, locale: string): string | null {
  const url = enabled ? phoneNumberUrl(locale) : null;
  const [isShown, setIsShown] = useState(false);

  useEffect(() => {
    if (!url) {
      return;
    }

    const ask = async () => {
      const response = await fetch(`${accountsApiUrl()}/api/v2/phone-codes`);
      if (response.ok) {
        setIsShown(showsPhoneLink(await response.json()));
      }
    };

    ask().catch(() => {});
  }, [url]);

  return isShown ? url : null;
}
