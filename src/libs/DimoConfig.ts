import { initializeDimoSDK } from '@dimo-network/login-with-dimo';

// No apiKey: a developer license signer key must never reach the browser. Login
// with DIMO needs only the client ID and redirect URI.
export const initializeDimo = () => {
  const clientId = process.env.NEXT_PUBLIC_DIMO_CLIENT_ID;
  const redirectUri = process.env.NEXT_PUBLIC_DIMO_REDIRECT_URI;
  const environment = process.env.NEXT_PUBLIC_DIMO_ENV as 'development' | 'production';

  if (!clientId || !redirectUri) {
    throw new Error('DIMO environment variables are not properly configured');
  }

  initializeDimoSDK({
    clientId,
    redirectUri,
    environment,
    options: {
      forceEmail: true,
    },
  });

  console.warn('DIMO SDK initialized successfully');
};
