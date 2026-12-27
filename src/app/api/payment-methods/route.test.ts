import { NextRequest } from 'next/server';
import { DELETE, GET, POST, PUT } from './route';

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  customersRetrieve: vi.fn(),
  customersUpdate: vi.fn(),
  pmRetrieve: vi.fn(),
  pmList: vi.fn(),
  pmUpdate: vi.fn(),
  pmDetach: vi.fn(),
  pmAttach: vi.fn(),
}));

vi.mock('@/libs/Session', () => ({ getSession: mocks.getSession }));
vi.mock('@/libs/Stripe', () => ({
  stripe: () => ({
    customers: { retrieve: mocks.customersRetrieve, update: mocks.customersUpdate },
    paymentMethods: {
      retrieve: mocks.pmRetrieve,
      list: mocks.pmList,
      update: mocks.pmUpdate,
      detach: mocks.pmDetach,
      attach: mocks.pmAttach,
    },
  }),
}));

const MINE = 'cus_mine00000000';
const THEIRS = 'cus_theirs000000';

const req = (method: string, query = '', body?: unknown) =>
  new NextRequest(`https://account.example.com/api/payment-methods${query}`, {
    method,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

describe('payment-methods: a customer that is not yours', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({ userId: 'u1', userEmail: 'me@example.com', stripeCustomerId: MINE });
    mocks.customersRetrieve.mockImplementation(async (id: string) =>
      id === THEIRS
        ? { id, email: 'victim@example.com', metadata: { userId: 'victim' } }
        : { id, email: 'me@example.com', metadata: {}, invoice_settings: {} },
    );
    mocks.pmRetrieve.mockImplementation(async (id: string) => ({ id, customer: id === 'pm_theirs' ? THEIRS : MINE }));
    mocks.pmList.mockResolvedValue({ data: [] });
  });

  it('does not list their cards', async () => {
    const res = await GET(req('GET', `?customer_id=${THEIRS}`));

    expect(res.status).toBe(404);
    expect(mocks.pmList).not.toHaveBeenCalled();
  });

  it('lists your own cards', async () => {
    const res = await GET(req('GET', `?customer_id=${MINE}`));

    expect(res.status).toBe(200);
    expect(mocks.pmList).toHaveBeenCalledWith(expect.objectContaining({ customer: MINE }));
  });

  it('does not detach their card', async () => {
    const res = await DELETE(req('DELETE', '', { paymentMethodId: 'pm_theirs' }));

    expect(res.status).toBe(404);
    expect(mocks.pmDetach).not.toHaveBeenCalled();
  });

  it('does not change their card billing details', async () => {
    const res = await PUT(req('PUT', '', { cardId: 'pm_theirs', customerId: MINE, name: 'x' }));

    expect(res.status).toBe(404);
    expect(mocks.pmUpdate).not.toHaveBeenCalled();
  });

  it('does not set a default card on their customer', async () => {
    const res = await POST(req('POST', '', { customerId: THEIRS, paymentMethodId: 'pm_mine', action: 'set_default' }));

    expect(res.status).toBe(404);
    expect(mocks.customersUpdate).not.toHaveBeenCalled();
  });

  it('refuses a customer owned by another user ID even when the email matches', async () => {
    mocks.customersRetrieve.mockResolvedValue({ id: THEIRS, email: 'me@example.com', metadata: { userId: 'victim' } });

    const res = await GET(req('GET', `?customer_id=${THEIRS}`));

    expect(res.status).toBe(404);
    expect(mocks.pmList).not.toHaveBeenCalled();
  });

  it('accepts a customer whose metadata.userId is yours', async () => {
    mocks.getSession.mockResolvedValue({ userId: 'u1', userEmail: 'other@example.com' });
    mocks.customersRetrieve.mockResolvedValue({ id: THEIRS, email: 'x@example.com', metadata: { userId: 'u1' }, invoice_settings: {} });

    const res = await GET(req('GET', `?customer_id=${THEIRS}`));

    expect(res.status).toBe(200);
  });

  it('accepts a customer found by your email when the session has no customer ID', async () => {
    mocks.getSession.mockResolvedValue({ userId: 'u1', userEmail: 'Me@Example.com' });

    const res = await GET(req('GET', `?customer_id=${MINE}`));

    expect(res.status).toBe(200);
  });
});
