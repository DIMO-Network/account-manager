/**
 * Chains where recovery is self-paid (DIMO doesn't pay gas there): Ethereum and, on the testnet
 * flow, Sepolia. The user's signer wallet sends the transactions and pays for them in ETH; see
 * self-paid.ts. No imports, so UI code can use it without pulling in the signing stack.
 */
export const SELF_PAID_CHAIN_IDS: readonly number[] = [1, 11155111];

export const isSelfPaidChainId = (chainId: number): boolean => SELF_PAID_CHAIN_IDS.includes(chainId);

/** The preview's gas line on these chains. */
export const SELF_PAID_GAS_LABEL = 'Paid in ETH by your signer wallet';
