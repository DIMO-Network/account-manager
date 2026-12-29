import type { MenuItemConfig } from '@/types/menu';
import { SignOutButton } from '@/components/auth/SignOutButton';
import { CarIcon, DelegateIcon, HomeIcon, LogoutIcon, PhoneIcon, RecoveryIcon, TransactionIcon, WalletIcon } from '@/components/Icons';
import { LocaleSwitcher } from '@/components/LocaleSwitcher';
import { MenuActionButton } from '@/components/Menu/MenuActionButton';
import { FEATURE_FLAGS } from '@/utils/FeatureFlags';

export type AuthNavigationTranslations = {
  dashboard_link: string;
  delegate_link: string;
  payment_methods_link: string;
  parking_link: string;
  phone_number_link: string;
  recovery_link: string;
  transactions_link: string;
  user_profile_link: string;
  sign_out: string;
  subscriptions_link: string;
};

export type PublicNavigationTranslations = {
  home_link: string;
  sign_in_link: string;
};

const hiddenFromProduction = FEATURE_FLAGS.hiddenFromProduction;

export const createAuthNavigation = (
  translations: AuthNavigationTranslations,
  options?: {
    hidePaymentMethods?: boolean;
    disablePaymentMethods?: boolean;
    customerId?: string;
    phoneNumberUrl?: string | null;
  },
): MenuItemConfig[] => {
  const menuItems: MenuItemConfig[] = [
    // Main menu items
    {
      label: translations.subscriptions_link,
      icon: HomeIcon,
      iconClassName: 'h-5 w-5 text-text-secondary',
      link: '/dashboard/',
      section: 'main',
    },
  ];

  // Add payment methods link based on options
  if (options?.hidePaymentMethods) {
    // Don't add the link at all
  } else if (options?.disablePaymentMethods) {
    menuItems.push({
      label: translations.payment_methods_link,
      icon: WalletIcon,
      iconClassName: 'h-5 w-5 text-text-secondary opacity-50',
      link: '#',
      section: 'main',
      disabled: true,
    });
  } else {
    // Add normal payment methods link
    menuItems.push({
      label: translations.payment_methods_link,
      icon: WalletIcon,
      iconClassName: 'h-5 w-5 text-text-secondary',
      link: '/payment-methods/',
      section: 'main',
    });
  }

  // Add transactions link
  menuItems.push({
    label: translations.transactions_link,
    icon: TransactionIcon,
    iconClassName: 'h-5 w-5 text-text-secondary',
    link: '/transactions/',
    section: 'main',
  });

  menuItems.push({
    label: translations.parking_link,
    icon: CarIcon,
    iconClassName: 'h-5 w-5 text-text-secondary',
    link: '/parking/',
    section: 'main',
  });

  // Add recovery link
  menuItems.push({
    label: translations.recovery_link,
    icon: RecoveryIcon,
    iconClassName: 'h-5 w-5 text-text-secondary',
    link: '/recovery/',
    section: 'main',
  });

  // Add delegate link
  menuItems.push({
    label: translations.delegate_link,
    icon: DelegateIcon,
    iconClassName: 'h-5 w-5 text-text-secondary',
    link: '/delegate/',
    section: 'main',
  });

  // Login's page, not one of ours, so it opens in a new tab
  if (options?.phoneNumberUrl) {
    menuItems.push({
      label: translations.phone_number_link,
      icon: PhoneIcon,
      iconClassName: 'h-5 w-5 text-text-secondary',
      link: options.phoneNumberUrl,
      external: true,
      section: 'main',
    });
  }

  // Bottom navigation items
  menuItems.push(
    {
      label: translations.sign_out,
      icon: LogoutIcon,
      iconClassName: 'h-5 w-5 text-text-secondary',
      component: (
        <SignOutButton>
          <MenuActionButton>
            <LogoutIcon className="h-5 w-5" />
            {translations.sign_out}
          </MenuActionButton>
        </SignOutButton>
      ),
      section: 'bottom',
    },
  );

  // Show locale switcher if not in production mode
  if (!hiddenFromProduction) {
    menuItems.push({
      label: 'Locale',
      component: <LocaleSwitcher />,
      section: 'bottom',
    });
  }

  return menuItems;
};

export const createPublicNavigation = (translations: PublicNavigationTranslations): MenuItemConfig[] => {
  const menuItems: MenuItemConfig[] = [
    // Main menu items
    {
      label: translations.home_link,
      icon: HomeIcon,
      iconClassName: 'h-5 w-5 text-text-secondary',
      link: '/',
      section: 'main',
    },
  ];

  // Bottom navigation items
  menuItems.push({
    label: translations.sign_in_link,
    link: '/sign-in/',
    section: 'bottom',
  });

  // Only add locale switcher if not in production mode
  if (!hiddenFromProduction) {
    menuItems.push({
      label: 'Locale',
      component: <LocaleSwitcher />,
      section: 'bottom',
    });
  }

  return menuItems;
};
