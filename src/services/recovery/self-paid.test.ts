import type { SelfPaidAccount, SelfPaidDeps } from './self-paid';
import { parseEther } from 'viem';
import { deploySelfPaid, executeSelfPaid, isAccountDeployed, isSelfPaidChain } from './self-paid';
import { isSelfPaidChainId } from './self-paid-chains';
import { SupportedChains } from './turnkey-bridge';

const ACCOUNT = '0xAbCdEf0000000000000000000000000000000001';
const SIGNER = '0x2222222222222222222222222222222222222222';
const FACTORY: `0x${string}` = '0xd703aaE79538628d27099B8c4f621bE4CCd142d5';
const RECIPIENT = '0x1111111111111111111111111111111111111111';

const GWEI = BigInt(1_000_000_000);

const setup = ({ deployed = false, balance = parseEther('1'), estimate = BigInt(100_000) } = {}) => {
  const publicClient = {
    call: vi.fn(async () => ({ data: deployed ? ('0x1234' as const) : undefined })),
    estimateGas: vi.fn(async () => estimate),
    estimateFeesPerGas: vi.fn(async () => ({ maxFeePerGas: BigInt(10) * GWEI, maxPriorityFeePerGas: GWEI })),
    getBalance: vi.fn(async () => balance),
    waitForTransactionReceipt: vi.fn(async () => ({ status: 'success' as const, transactionHash: '0xmined' as `0x${string}` })),
  };
  const walletClient = { sendTransaction: vi.fn(async () => '0xsent' as const) };
  const deps: SelfPaidDeps = { publicClient, walletClient, signer: SIGNER, networkName: 'Ethereum' };
  const account: SelfPaidAccount = {
    address: ACCOUNT,
    getFactoryArgs: vi.fn(async () => ({ factory: FACTORY, factoryData: '0xfac7' as const })),
    encodeCalls: vi.fn(async () => '0xe0ec' as const),
  };
  return { publicClient, walletClient, deps, account };
};

describe('self-paid recovery', () => {
  it('applies to Ethereum and Sepolia only', () => {
    expect(isSelfPaidChain(SupportedChains.ETHEREUM)).toBe(true);
    expect(isSelfPaidChain(SupportedChains.POLYGON)).toBe(false);
    expect(isSelfPaidChain(SupportedChains.BASE)).toBe(false);
    expect([1, 11155111, 137, 80002, 8453, 84532].map(isSelfPaidChainId)).toEqual([true, true, false, false, false, false]);
  });

  it('checks deployment with Kernel accountId(), an uncached eth_call', async () => {
    const { publicClient } = setup({ deployed: true });

    expect(await isAccountDeployed(publicClient, ACCOUNT)).toBe(true);
    expect(publicClient.call).toHaveBeenCalledWith({ to: ACCOUNT, data: '0x9cfd7cff' });

    publicClient.call.mockResolvedValueOnce({ data: '0x' } as never);

    expect(await isAccountDeployed(publicClient, ACCOUNT)).toBe(false);
  });

  describe('deploySelfPaid', () => {
    it('sends the factory call from the signer, with gas headroom, and returns the mined hash', async () => {
      const { deps, account, publicClient, walletClient } = setup();

      const result = await deploySelfPaid(deps, account);

      expect(result).toEqual({ success: true, transactionHash: '0xmined' });
      expect(publicClient.estimateGas).toHaveBeenCalledWith({ account: SIGNER, to: FACTORY, data: '0xfac7' });
      expect(walletClient.sendTransaction).toHaveBeenCalledWith({
        to: FACTORY,
        data: '0xfac7',
        gas: BigInt(120_000),
        maxFeePerGas: BigInt(10) * GWEI,
        maxPriorityFeePerGas: GWEI,
      });
      expect(publicClient.waitForTransactionReceipt).toHaveBeenCalledWith({ hash: '0xsent' });
    });

    it('sends nothing when the account is already deployed', async () => {
      const { deps, account, walletClient } = setup({ deployed: true });

      expect(await deploySelfPaid(deps, account)).toEqual({ success: true });
      expect(walletClient.sendTransaction).not.toHaveBeenCalled();
    });

    it('names the signer wallet and the ETH it needs when it can\'t pay, and sends nothing', async () => {
      // 120,000 gas at 10 gwei = 0.0012 ETH
      const { deps, account, walletClient } = setup({ balance: parseEther('0.001') });

      const result = await deploySelfPaid(deps, account);

      expect(result.success).toBe(false);
      expect(result.error).toContain(SIGNER);
      expect(result.error).toContain('0.0012 ETH');
      expect(result.error).toContain('0.001 ETH');
      expect(result.error).toContain('Nothing was sent');
      expect(walletClient.sendTransaction).not.toHaveBeenCalled();
    });

    it('reports a deployment that reverts on-chain', async () => {
      const { deps, account, publicClient } = setup();
      publicClient.waitForTransactionReceipt.mockResolvedValueOnce({ status: 'reverted' as never, transactionHash: '0xbad' });

      const result = await deploySelfPaid(deps, account);

      expect(result.success).toBe(false);
      expect(result.error).toContain('0xbad');
    });
  });

  describe('executeSelfPaid', () => {
    const call = { to: RECIPIENT as `0x${string}`, value: BigInt(42), data: '0x' as const };

    it('has the smart account make the call, sent to the account by the signer', async () => {
      const { deps, account, walletClient } = setup({ deployed: true });

      const result = await executeSelfPaid(deps, account, call);

      expect(result).toEqual({ success: true, transactionHash: '0xmined' });
      expect(account.encodeCalls).toHaveBeenCalledWith([call]);
      expect(walletClient.sendTransaction).toHaveBeenCalledWith(expect.objectContaining({ to: ACCOUNT, data: '0xe0ec' }));
    });

    it('refuses before the account is deployed: the call would "succeed" without doing anything', async () => {
      const { deps, account, walletClient, publicClient } = setup({ deployed: false });

      const result = await executeSelfPaid(deps, account, call);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Deploy it first');
      expect(publicClient.estimateGas).not.toHaveBeenCalled();
      expect(walletClient.sendTransaction).not.toHaveBeenCalled();
    });

    it('sends nothing when the call would revert (the estimate simulates it)', async () => {
      const { deps, account, walletClient, publicClient } = setup({ deployed: true });
      publicClient.estimateGas.mockRejectedValueOnce(new Error('execution reverted: ERC20: transfer amount exceeds balance'));

      const result = await executeSelfPaid(deps, account, call);

      expect(result.success).toBe(false);
      expect(result.error).toContain('nothing was sent');
      expect(result.error).toContain('transfer amount exceeds balance');
      expect(walletClient.sendTransaction).not.toHaveBeenCalled();
    });

    it('reports a call that reverts on-chain', async () => {
      const { deps, account, publicClient } = setup({ deployed: true });
      publicClient.waitForTransactionReceipt.mockResolvedValueOnce({ status: 'reverted' as never, transactionHash: '0xbad' });

      const result = await executeSelfPaid(deps, account, call);

      expect(result).toEqual({ success: false, error: 'Transaction reverted on-chain (0xbad)' });
    });
  });
});
