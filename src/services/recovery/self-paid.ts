import type { Address, Hex, TransactionReceipt } from 'viem';
import type { TransactionCall } from '@/services/transaction-builder/types';
import { BaseError, formatEther } from 'viem';
import { SupportedChains } from './turnkey-bridge';

/**
 * Self-paid recovery, used on Ethereum, where DIMO doesn't pay gas.
 *
 * No bundler or paymaster is involved. The user's signer wallet owns the smart account: the Kernel's
 * ECDSA validator accepts calls made directly by its owner. So the signer sends two plain
 * transactions and pays for them in its own ETH:
 * 1. Deploy: a transaction to the factory, carrying the factory data the smart account would otherwise
 *    put in a UserOperation's initCode. The account lands at the same address as on other chains.
 * 2. Recover: a transaction to the smart account itself, calling execute with the same encoding a
 *    UserOperation would carry. The tokens move out of the smart account; the signer pays only gas.
 */

/** Ethereum (Sepolia on the testnet flow); the chain ids are in self-paid-chains.ts. */
export const isSelfPaidChain = (chain: SupportedChains): boolean => chain === SupportedChains.ETHEREUM;

// Headroom on the estimate; unused gas isn't charged
const GAS_HEADROOM_PERCENT = BigInt(120);

// Kernel's accountId(), which answers only once the account has code
const ACCOUNT_ID_SELECTOR: Hex = '0x9cfd7cff';

export type SelfPaidPublicClient = {
  call: (args: { to: Address; data: Hex }) => Promise<{ data?: Hex }>;
  estimateGas: (args: { account: Address; to: Address; data: Hex }) => Promise<bigint>;
  estimateFeesPerGas: () => Promise<{ maxFeePerGas: bigint; maxPriorityFeePerGas: bigint }>;
  getBalance: (args: { address: Address }) => Promise<bigint>;
  waitForTransactionReceipt: (args: { hash: Hex }) => Promise<Pick<TransactionReceipt, 'status' | 'transactionHash'>>;
};

export type SelfPaidWalletClient = {
  sendTransaction: (args: {
    to: Address;
    data: Hex;
    gas: bigint;
    maxFeePerGas: bigint;
    maxPriorityFeePerGas: bigint;
  }) => Promise<Hex>;
};

export type SelfPaidDeps = {
  publicClient: SelfPaidPublicClient;
  walletClient: SelfPaidWalletClient;
  /** The signer wallet that sends and pays. */
  signer: Address;
  /** For messages, e.g. "Ethereum". */
  networkName: string;
};

export type SelfPaidAccount = {
  address: Address;
  getFactoryArgs: () => Promise<{ factory?: Address; factoryData?: Hex }>;
  encodeCalls: (calls: { to: Address; value: bigint; data: Hex }[]) => Promise<Hex>;
};

export type SelfPaidResult = {
  success: boolean;
  transactionHash?: string;
  error?: string;
};

/**
 * Whether the smart account has code now. An eth_call rather than eth_getCode: DIMO's RPC proxy caches
 * eth_getCode for a minute, which would still say "not deployed" right after a deploy.
 */
export async function isAccountDeployed(publicClient: SelfPaidPublicClient, address: Address): Promise<boolean> {
  const { data } = await publicClient.call({ to: address, data: ACCOUNT_ID_SELECTOR });
  return !!data && data !== '0x';
}

const shortError = (error: unknown): string =>
  error instanceof BaseError
    ? error.shortMessage
    : error instanceof Error
      ? error.message
      : 'Unknown error';

/**
 * Sends one transaction from the signer, after checking it would succeed (the gas estimate simulates
 * it) and that the signer holds enough ETH to pay for it. Nothing is sent when either check fails.
 */
async function sendFromSigner(deps: SelfPaidDeps, to: Address, data: Hex): Promise<SelfPaidResult> {
  const { publicClient, walletClient, signer, networkName } = deps;

  let gas: bigint;
  try {
    gas = (await publicClient.estimateGas({ account: signer, to, data })) * GAS_HEADROOM_PERCENT / BigInt(100);
  } catch (error) {
    return { success: false, error: `This transaction would fail on ${networkName}, so nothing was sent: ${shortError(error)}` };
  }

  const { maxFeePerGas, maxPriorityFeePerGas } = await publicClient.estimateFeesPerGas();
  const maxCost = gas * maxFeePerGas;
  const balance = await publicClient.getBalance({ address: signer });
  if (balance < maxCost) {
    return {
      success: false,
      error: `On ${networkName}, gas is paid in ETH by your signer wallet ${signer}, not by DIMO. `
        + `This step needs up to ${formatEther(maxCost)} ETH and the wallet holds ${formatEther(balance)} ETH. `
        + `Send ETH to ${signer} and try again. Nothing was sent.`,
    };
  }

  const hash = await walletClient.sendTransaction({ to, data, gas, maxFeePerGas, maxPriorityFeePerGas });
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== 'success') {
    return { success: false, error: `Transaction reverted on-chain (${receipt.transactionHash})` };
  }
  return { success: true, transactionHash: receipt.transactionHash };
}

/** Deploys the smart account with a transaction from the signer; nothing is sent if it is already deployed. */
export async function deploySelfPaid(deps: SelfPaidDeps, account: SelfPaidAccount): Promise<SelfPaidResult> {
  if (await isAccountDeployed(deps.publicClient, account.address)) {
    return { success: true };
  }
  const { factory, factoryData } = await account.getFactoryArgs();
  if (!factory || !factoryData) {
    return { success: false, error: 'Could not build the deployment for this smart account. Nothing was sent.' };
  }
  return sendFromSigner(deps, factory, factoryData);
}

/** Has the smart account make one call, through a transaction from its owner, the signer. */
export async function executeSelfPaid(
  deps: SelfPaidDeps,
  account: SelfPaidAccount,
  call: TransactionCall,
): Promise<SelfPaidResult> {
  // A call to an address without code "succeeds" without doing anything, so check first
  if (!(await isAccountDeployed(deps.publicClient, account.address))) {
    return {
      success: false,
      error: `Your smart account isn't deployed on ${deps.networkName} yet. Deploy it first. Nothing was sent.`,
    };
  }
  const callData = await account.encodeCalls([{ to: call.to, value: call.value, data: call.data }]);
  return sendFromSigner(deps, account.address, callData);
}
