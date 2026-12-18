import { createRecoveryService, RecoveryService } from './recovery-service';
import { SupportedChains } from './turnkey-bridge';

const mocks = vi.hoisted(() => ({
  getKernelClient: vi.fn(),
  sendUserOperation: vi.fn(),
  waitForUserOperationReceipt: vi.fn(),
  encodeCalls: vi.fn(),
  createReadWriteSession: vi.fn(),
  getSignerAndKernelAccount: vi.fn(),
  getPublicClient: vi.fn(() => ({ chain: { name: 'Ethereum' } })),
  getWalletClient: vi.fn(() => ({ wallet: true })),
  deploySelfPaid: vi.fn(),
  executeSelfPaid: vi.fn(),
}));

vi.mock('./turnkey-bridge', async importOriginal => ({
  ...(await importOriginal<typeof import('./turnkey-bridge')>()),
  getTurnkeyClient: vi.fn(() => ({})),
  getTurnkeyWalletAddress: vi.fn(async () => '0x2222222222222222222222222222222222222222'),
  createTurnkeyClient: vi.fn(() => ({
    passkeyClient: () => ({ createReadWriteSession: mocks.createReadWriteSession }),
  })),
}));

vi.mock('./zerodev-service', () => ({
  getKernelClient: mocks.getKernelClient,
  getSignerAndKernelAccount: mocks.getSignerAndKernelAccount,
  getPublicClient: mocks.getPublicClient,
  getWalletClient: mocks.getWalletClient,
}));

vi.mock('./self-paid', async importOriginal => ({
  ...(await importOriginal<typeof import('./self-paid')>()),
  deploySelfPaid: mocks.deploySelfPaid,
  executeSelfPaid: mocks.executeSelfPaid,
}));

const SIGNER = '0x2222222222222222222222222222222222222222';

const WALLET = '0xAbCdEf0000000000000000000000000000000001';
const OTHER = '0x9999999999999999999999999999999999999999';
const RECIPIENT = '0x1111111111111111111111111111111111111111';

const kernelClientAt = (address: string) => ({
  account: { address, encodeCalls: mocks.encodeCalls },
  sendUserOperation: mocks.sendUserOperation,
  waitForUserOperationReceipt: mocks.waitForUserOperationReceipt,
});

const createService = () => new RecoveryService({
  dimoToken: 'bundle',
  subOrganizationId: 'sub-org',
  walletAddress: WALLET,
  eKey: 'ekey',
});

describe('RecoveryService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.sendUserOperation.mockResolvedValue('0xuserop');
    mocks.encodeCalls.mockResolvedValue('0xencoded');
    mocks.waitForUserOperationReceipt.mockResolvedValue({ success: true, receipt: { transactionHash: '0xtx' } });
  });

  describe('deployAccount', () => {
    it('should deploy when the derived smart account matches the DIMO wallet', async () => {
      mocks.getKernelClient.mockResolvedValue(kernelClientAt(WALLET.toLowerCase()));

      const result = await createService().deployAccount(SupportedChains.POLYGON);

      expect(result).toEqual({ success: true, transactionHash: '0xuserop' });
      expect(mocks.sendUserOperation).toHaveBeenCalledTimes(1);
    });

    it('should refuse to deploy when the derived smart account differs from the DIMO wallet', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      mocks.getKernelClient.mockResolvedValue(kernelClientAt(OTHER));

      const result = await createService().deployAccount(SupportedChains.POLYGON);

      expect(result.success).toBe(false);
      expect(result.error).toContain(OTHER);
      expect(result.error).toContain(WALLET);
      expect(mocks.sendUserOperation).not.toHaveBeenCalled();
    });
  });

  describe('executeTransaction', () => {
    it('should send the given call and return the mined transaction hash', async () => {
      mocks.getKernelClient.mockResolvedValue(kernelClientAt(WALLET));

      const result = await createService().executeTransaction({
        targetChain: SupportedChains.BASE,
        to: RECIPIENT,
        value: BigInt('42'),
        data: '0x',
      });

      expect(result).toEqual({ success: true, transactionHash: '0xtx' });
      expect(mocks.encodeCalls).toHaveBeenCalledWith([{ to: RECIPIENT, value: BigInt('42'), data: '0x' }]);
      expect(mocks.sendUserOperation).toHaveBeenCalledWith({ callData: '0xencoded' });
      expect(mocks.waitForUserOperationReceipt).toHaveBeenCalledWith({ hash: '0xuserop' });
    });

    it('should report failure when the user operation reverts on-chain', async () => {
      mocks.getKernelClient.mockResolvedValue(kernelClientAt(WALLET));
      mocks.waitForUserOperationReceipt.mockResolvedValue({ success: false, receipt: { transactionHash: '0xtx' } });

      const result = await createService().executeTransaction({
        targetChain: SupportedChains.BASE,
        to: RECIPIENT,
        value: BigInt('42'),
        data: '0x',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('0xtx');
    });

    it('should refuse to send when the derived smart account differs from the DIMO wallet', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      mocks.getKernelClient.mockResolvedValue(kernelClientAt(OTHER));

      const result = await createService().executeTransaction({
        targetChain: SupportedChains.BASE,
        to: RECIPIENT,
        value: BigInt('42'),
        data: '0x',
      });

      expect(result.success).toBe(false);
      expect(mocks.sendUserOperation).not.toHaveBeenCalled();
    });
  });
});

describe('RecoveryService on Ethereum (self-paid)', () => {
  const selfPaidAt = (address: string) => ({
    signer: { address: SIGNER },
    account: { address, encodeCalls: mocks.encodeCalls },
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should deploy through the signer, with no kernel client', async () => {
    mocks.getSignerAndKernelAccount.mockResolvedValue(selfPaidAt(WALLET));
    mocks.deploySelfPaid.mockResolvedValue({ success: true, transactionHash: '0xdeploy' });

    const result = await createService().deployAccount(SupportedChains.ETHEREUM);

    expect(result).toEqual({ success: true, transactionHash: '0xdeploy' });
    expect(mocks.getKernelClient).not.toHaveBeenCalled();
    expect(mocks.sendUserOperation).not.toHaveBeenCalled();

    const [deps, account] = mocks.deploySelfPaid.mock.calls[0]!;

    expect(account.address).toBe(WALLET);
    expect(deps).toMatchObject({ signer: SIGNER, networkName: 'Ethereum', walletClient: { wallet: true } });
  });

  it('should execute through the signer', async () => {
    mocks.getSignerAndKernelAccount.mockResolvedValue(selfPaidAt(WALLET));
    mocks.executeSelfPaid.mockResolvedValue({ success: true, transactionHash: '0xexec' });

    const result = await createService().executeTransaction({
      targetChain: SupportedChains.ETHEREUM,
      to: RECIPIENT,
      value: BigInt('42'),
      data: '0x',
    });

    expect(result).toEqual({ success: true, transactionHash: '0xexec' });
    expect(mocks.executeSelfPaid.mock.calls[0]![2]).toEqual({ to: RECIPIENT, value: BigInt('42'), data: '0x' });
    expect(mocks.getKernelClient).not.toHaveBeenCalled();
  });

  it('should refuse when the derived smart account differs from the DIMO wallet', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.getSignerAndKernelAccount.mockResolvedValue(selfPaidAt(OTHER));

    const deployed = await createService().deployAccount(SupportedChains.ETHEREUM);
    const executed = await createService().executeTransaction({
      targetChain: SupportedChains.ETHEREUM,
      to: RECIPIENT,
      value: BigInt('42'),
      data: '0x',
    });

    expect(deployed.success).toBe(false);
    expect(deployed.error).toContain(OTHER);
    expect(executed.success).toBe(false);
    expect(mocks.deploySelfPaid).not.toHaveBeenCalled();
    expect(mocks.executeSelfPaid).not.toHaveBeenCalled();
  });
});

describe('createRecoveryService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should refuse before any passkey prompt when the session has no sub-organization', async () => {
    await expect(createRecoveryService({
      dimoToken: 'dimo-token',
      subOrganizationId: undefined,
      walletAddress: WALLET,
    })).rejects.toThrow('Your session is missing your DIMO account details. Please sign out and sign in again.');

    expect(mocks.createReadWriteSession).not.toHaveBeenCalled();
  });

  it('should say the passkey was not accepted when the person cancels or picks another', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.createReadWriteSession.mockRejectedValue(Object.assign(new Error('denied'), { name: 'NotAllowedError' }));

    await expect(createRecoveryService({
      dimoToken: 'dimo-token',
      subOrganizationId: 'sub-org',
      walletAddress: WALLET,
    })).rejects.toThrow('Passkey authentication failed: it was cancelled, or the passkey chosen is not one for your DIMO account.');
  });
});
