import { getTranslations, setRequestLocale } from 'next-intl/server';
import { TransactionsLayoutClient } from './TransactionsLayoutClient';

export default async function TransactionsLayout(props: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await props.params;
  setRequestLocale(locale);
  const t = await getTranslations({
    locale,
    namespace: 'DashboardLayout',
  });

  return (
    <TransactionsLayoutClient
      translations={{
        dashboard_link: t('dashboard_link'),
        subscriptions_link: t('subscriptions_link'),
        payment_methods_link: t('payment_methods_link'),
        parking_link: t('parking_link'),
        transactions_link: t('transactions_link'),
        recovery_link: t('recovery_link'),
        delegate_link: t('delegate_link'),
        phone_number_link: t('phone_number_link'),
        user_profile_link: t('user_profile_link'),
        sign_out: t('sign_out'),
      }}
    >
      {props.children}
    </TransactionsLayoutClient>
  );
}
