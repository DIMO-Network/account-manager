'use client';

import type { Option } from '@/components/ui/Dropdown';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { formatEther } from 'viem';
import { RecoveryIcon } from '@/components/Icons';
import { Loading } from '@/components/Loading';
import { TransactionBuilder } from '@/components/transaction-builder';
import { PageHeader } from '@/components/ui';
import { Dropdown } from '@/components/ui/Dropdown';
import { useStripeCustomer } from '@/hooks/useStripeCustomer';
import { createRecoveryService } from '@/services/recovery/recovery-service';
import { isSelfPaidChainId } from '@/services/recovery/self-paid-chains';
import { SupportedChains } from '@/services/recovery/turnkey-bridge';
import { checkAccountDeployment, getAccountOwner, getPublicClient } from '@/services/recovery/zerodev-service';
import { BORDER_RADIUS, COLORS } from '@/utils/designSystem';

type RecoveryClientProps = {
  translations: {
    title: string;
    description: string;
    coming_soon: string;
  };
};

const isTestnet = process.env.NEXT_PUBLIC_RECOVERY_FLOW === 'testnet';
const NETWORKS = [
  {
    id: isTestnet ? 11155111 : 1, // Sepolia: 11155111, Mainnet: 1
    name: isTestnet ? 'Ethereum Sepolia (Testnet)' : 'Ethereum',
    symbol: 'ETH',
  },
  {
    id: isTestnet ? 80002 : 137, // Amoy: 80002, Polygon: 137
    name: isTestnet ? 'Polygon Amoy (Testnet)' : 'Polygon',
    symbol: 'MATIC',
  },
  {
    id: isTestnet ? 84532 : 8453, // Base Sepolia: 84532, Base: 8453
    name: isTestnet ? 'Base Sepolia (Testnet)' : 'Base',
    symbol: 'ETH',
  },
];

const SUPPORTED_CHAINS = {
  // Mainnet
  1: 'ETHEREUM',
  137: 'POLYGON',
  8453: 'BASE',
  // Testnets
  11155111: 'ETHEREUM', // Sepolia
  80002: 'POLYGON', // Amoy
  84532: 'BASE', // Base Sepolia
} as const;

const shortenAddress = (address: string): string => {
  if (!address || address.length < 10) {
    return address;
  }
  return `${address.slice(0, 4)}...${address.slice(-4)}`;
};

export function RecoveryClient({ translations }: RecoveryClientProps) {
  const router = useRouter();
  const { customerId, loading: customerLoading, error: customerError } = useStripeCustomer();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [walletAddress, setWalletAddress] = useState('');
  const [sessionData, setSessionData] = useState<any>(null);
  const [deploymentStatus, setDeploymentStatus] = useState<Record<string, { isDeployed: boolean }>>({});
  const [checkingDeployment, setCheckingDeployment] = useState(false);

  const [form, setForm] = useState({
    network: isTestnet ? '80002' : '137', // Default to Amoy (80002) in testnet, Polygon (137) in mainnet
  });

  // On Ethereum the user's signer wallet pays the gas: show which wallet, and what it holds
  const selfPaid = isSelfPaidChainId(Number(form.network));
  const [signerWallet, setSignerWallet] = useState<{ address: `0x${string}`; balance: bigint | null } | null>(null);

  useEffect(() => {
    if (!selfPaid || !sessionData?.walletAddress) {
      return;
    }
    let cancelled = false;
    (async () => {
      const owner = await getAccountOwner(sessionData.walletAddress);
      if (!owner) {
        return;
      }
      const balance = await getPublicClient(SupportedChains.ETHEREUM)
        .getBalance({ address: owner })
        .catch(() => null);
      if (!cancelled) {
        setSignerWallet({ address: owner, balance });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selfPaid, sessionData?.walletAddress]);

  const checkDeploymentStatus = async (walletAddress: string) => {
    if (!walletAddress) {
      return;
    }

    setCheckingDeployment(true);
    const status: Record<string, { isDeployed: boolean }> = {};

    try {
      // Only check networks that match the current environment (testnet vs mainnet)
      const networksToCheck = isTestnet
        ? Object.entries(SUPPORTED_CHAINS).filter(([chainId]) =>
            ['11155111', '80002', '84532'].includes(chainId),
          )
        : Object.entries(SUPPORTED_CHAINS).filter(([chainId]) =>
            ['1', '137', '8453'].includes(chainId),
          );

      for (const [chainId, chainName] of networksToCheck) {
        const result = await checkAccountDeployment(walletAddress, chainName as SupportedChains);
        status[chainId] = result;
      }

      setDeploymentStatus(status);
    } catch (error) {
      console.error('Error checking deployment status:', error);
    } finally {
      setCheckingDeployment(false);
    }
  };

  const getExplorerUrl = (chainId: number, address: string) => {
    const baseUrls: Record<number, string> = {
      1: 'https://etherscan.io',
      11155111: 'https://sepolia.etherscan.io',
      137: 'https://polygonscan.com',
      80002: 'https://amoy.polygonscan.com',
      8453: 'https://basescan.org',
      84532: 'https://sepolia.basescan.org',
    };

    const baseUrl = baseUrls[chainId];
    return baseUrl ? `${baseUrl}/address/${address}` : '#';
  };

  useEffect(() => {
    if (customerLoading) {
      return;
    }

    if (customerError || !customerId) {
      router.push('/');
      return;
    }

    // Fetch Login With DIMO session data for smart account deployment
    const fetchSessionData = async () => {
      try {
        const response = await fetch('/api/auth/me');
        if (response.ok) {
          const data = await response.json();
          console.warn('Session data:', data); // Debug: see what's in the session
          setSessionData(data);
          setWalletAddress(data.walletAddress || 'Wallet address not found');

          // Check smart account deployment status across all supported networks
          if (data.walletAddress) {
            await checkDeploymentStatus(data.walletAddress);
          }
        } else {
          setWalletAddress('Error loading session data');
        }
      } catch (error) {
        console.error('Failed to get session data:', error);
        setWalletAddress('Error loading session data');
      }
    };

    fetchSessionData();
  }, [customerId, customerLoading, customerError, router]);

  const handleNetworkChange = (value: string) => {
    setForm(f => ({ ...f, network: value }));
  };

  // Convert NETWORKS to Dropdown options format
  const networkOptions: Option[] = useMemo(() => {
    return NETWORKS.map((network) => {
      const isDeployed = deploymentStatus[network.id]?.isDeployed || false;
      return {
        value: String(network.id),
        label: `${network.name} (Chain ID: ${network.id})${isDeployed ? ' - Already deployed' : ' - Ready for deployment'}`,
      };
    });
  }, [deploymentStatus]);

  // Deploy smart account to the selected blockchain network using Login With DIMO session data and Turnkey
  const handleDeployAccount = async () => {
    setLoading(true);
    setError('');

    try {
      if (!sessionData?.walletAddress || !sessionData?.dimoToken) {
        throw new Error('Missing required session data (walletAddress, dimoToken)');
      }

      const networkId = Number.parseInt(form.network);
      const chainName = SUPPORTED_CHAINS[networkId as keyof typeof SUPPORTED_CHAINS];

      if (!chainName) {
        throw new Error('Unsupported network selected');
      }

      // Create recovery service using LIWD session (it refuses a session with no
      // sub-organization, asking the person to sign in again)
      const recoveryService = await createRecoveryService({
        dimoToken: sessionData.dimoToken,
        subOrganizationId: sessionData.subOrganizationId,
        walletAddress: sessionData.walletAddress,
      });

      // Deploy account on target chain
      const result = await recoveryService.deployAccount(chainName as SupportedChains);

      if (result.success) {
        setError('');

        // Update deployment status immediately so transaction builder shows
        setDeploymentStatus(prev => ({
          ...prev,
          [form.network]: { isDeployed: true },
        }));

        // Optionally re-check deployment status after a short delay to confirm on-chain
        // This is useful for AA transactions which may take a moment to be confirmed
        const addressToCheck = sessionData.walletAddress;
        if (addressToCheck) {
          setTimeout(async () => {
            await checkDeploymentStatus(addressToCheck);
          }, 3000); // Wait 3 seconds then re-check
        }
      } else {
        throw new Error(result.error || 'Deployment failed');
      }
    } catch (error) {
      console.error('Deployment error:', error);

      setError(error instanceof Error ? error.message : 'Account deployment failed');
    } finally {
      setLoading(false);
    }
  };

  const renderContent = () => {
    if (customerLoading) {
      return (
        <div className={`${BORDER_RADIUS.xl} ${COLORS.background.secondary} p-6`}>
          <div className="flex items-center justify-center">
            <Loading className="mx-auto" />
          </div>
        </div>
      );
    }

    return (
      <>
        {/* Content */}
        <div className={`${BORDER_RADIUS.xl} ${COLORS.background.secondary} p-6`}>
          <h3 className={`text-lg font-semibold ${COLORS.text.primary} mb-4`}>1. Deploy Smart Account</h3>
          <div className="space-y-4">
            {/* Wallet Address Display */}
            <div>
              <label htmlFor="wallet-address" className="block text-sm font-medium mb-1">
                Your Wallet Address
              </label>
              <div id="wallet-address" className="flex flex-row rounded-md bg-surface-sunken px-4 py-2 w-full text-gray-400">
                {walletAddress
                  ? (
                      <>
                        <span className="md:hidden">{shortenAddress(walletAddress)}</span>
                        <span className="hidden md:inline">{walletAddress}</span>
                      </>
                    )
                  : (
                      'Loading...'
                    )}
              </div>
              <p className="text-xs text-gray-500 mt-1">
                This address will be deployed on the selected network
              </p>
            </div>

            {/* Network Selection */}
            <div>
              <Dropdown
                backgroundColor="bg-surface-default"
                options={networkOptions}
                value={form.network}
                onChangeAction={handleNetworkChange}
                placeholder="Select a network"
                label="Where Are Your Tokens Stuck?"
                disabled={checkingDeployment}
                showSearch={false}
              />
              {isTestnet && (
                <p className="text-xs text-gray-500 mt-1">
                  Currently testing on testnets
                </p>
              )}

              {selfPaid && (
                <div className="mt-2 bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-blue-800">
                  <p>
                    DIMO doesn't pay gas on Ethereum. Deploying your smart account and each recovery
                    transaction are sent from your signer wallet, which pays the gas in ETH. Deploying uses
                    about 180,000 gas and each transfer about 80,000.
                  </p>
                  {signerWallet
                    ? (
                        <p className="mt-2">
                          Signer wallet:
                          {' '}
                          <span className="font-mono break-all">{signerWallet.address}</span>
                          {signerWallet.balance !== null && ` (${formatEther(signerWallet.balance)} ETH)`}
                          . Send ETH to this address before you start.
                        </p>
                      )
                    : (
                        <p className="mt-2">
                          If your signer wallet needs ETH, the error will show its address.
                        </p>
                      )}
                </div>
              )}

              {/* Deployment Status Indicator */}
              {checkingDeployment && (
                <div className="mt-2 text-xs text-gray-500">
                  Checking deployment status across networks...
                </div>
              )}
            </div>

            {/* Error Message */}
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <p className="text-red-800 text-sm">{error}</p>
              </div>
            )}

            {/* Deploy Account Button */}
            <div className="flex flex-col pt-4">
              {deploymentStatus[form.network]?.isDeployed
                ? (
                    <div className="text-center py-3 px-4 bg-gray-100 text-gray-600 rounded-full cursor-not-allowed">
                      Already deployed
                    </div>
                  )
                : (
                    <button
                      type="button"
                      onClick={handleDeployAccount}
                      disabled={loading || !walletAddress || checkingDeployment}
                      className={`${BORDER_RADIUS.full} font-medium w-full py-3 px-4 ${
                        loading || !walletAddress || checkingDeployment
                          ? 'bg-gray-400 text-gray-200 cursor-not-allowed'
                          : 'bg-blue-600 text-white hover:bg-blue-700 cursor-pointer'
                      }`}
                    >
                      {loading ? 'Deploying Account...' : checkingDeployment ? 'Checking Status...' : 'Deploy'}
                    </button>
                  )}
              {!walletAddress && (
                <p className="text-xs text-gray-500 mt-2 text-center">
                  Loading wallet address...
                </p>
              )}
            </div>

            {!checkingDeployment && walletAddress && deploymentStatus[form.network]?.isDeployed && (
              <div className="mt-2 p-3 bg-green-50 border border-green-200 rounded-md">
                <div className="flex items-start">
                  <div className="shrink-0">
                    <svg className="h-5 w-5 text-green-400" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                    </svg>
                  </div>
                  <div className="ml-3">
                    <p className="text-sm font-medium text-green-800">
                      Smart account already deployed on this network. Scroll down to use the transaction builder to recover your tokens.
                    </p>
                    <p className="text-xs text-green-600 mt-1">
                      <a
                        href={getExplorerUrl(Number(form.network), walletAddress)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-green-800"
                      >
                        View on blockchain explorer →
                      </a>
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </>
    );
  };

  return (
    <div className="flex flex-1 flex-col gap-4">
      {/* Header */}
      <PageHeader icon={<RecoveryIcon />} title={translations.title} className="mb-0" />
      <div className="flex flex-col gap-4 mb-4">
        <div className="flex flex-col">
          <h3 className="text-base font-medium leading-6">How This Works</h3>
          <p className="text-sm text-text-secondary font-light leading-4.5 mt-1">Your DIMO smart account has the same address across all networks (Ethereum, Polygon, Base). It's currently only deployed on Polygon (via ZeroDev in the DIMO Mobile app). If someone sends tokens to your address on a network where your smart account isn't deployed, they're stuck.</p>
          <ul className="text-sm text-text-secondary font-light leading-4.5 mt-1 list-disc list-outside ml-4">
            <li className="mt-1">First, deploy your smart account to the target network</li>
            <li className="mt-1">After deployment, you can use the transaction builder to transfer back your stuck tokens</li>
          </ul>
        </div>
        <div className="flex flex-col">
          <h3 className="text-base font-medium leading-6">Note</h3>
          <p className="text-sm text-text-secondary font-light leading-4.5 mt-1">
            This tool does not bridge tokens between networks. It just gives you access to manage them on the target network.
          </p>
        </div>
      </div>

      {/* Content */}
      {renderContent()}

      {/* Transaction Builder - Show when smart account is deployed */}
      {!customerLoading && !checkingDeployment && walletAddress && deploymentStatus[form.network]?.isDeployed && (
        <div className="mt-2">
          <TransactionBuilder
            key={form.network}
            networkId={form.network}
            walletAddress={walletAddress}
            sessionData={sessionData}
            onTransactionExecutedAction={(txHash) => {
              console.warn('Transaction executed:', txHash);
              // TODO: Handle transaction execution success
            }}
          />
        </div>
      )}
    </div>
  );
}
