import { stripe } from './Stripe';

type Owner = {
  userId?: string | null;
  userEmail?: string | null;
  stripeCustomerId?: string | null;
};

// Stripe search queries put the value in single quotes; a quote or backslash in
// the value would end the string and change the query.
export function stripeSearchValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, '\\\'');
}

// True when the Stripe customer belongs to the signed-in person. Every route
// that takes a customer ID from the request must check this before using it.
// In order: the customer stored in their session; a customer whose
// metadata.userId is their user ID; and, only for older customers created
// without a userId, one whose email is their email.
export async function ownsCustomer(customerId: unknown, owner: Owner): Promise<boolean> {
  if (typeof customerId !== 'string' || !customerId.startsWith('cus_')) {
    return false;
  }
  if (owner.stripeCustomerId && customerId === owner.stripeCustomerId) {
    return true;
  }
  try {
    const customer = await stripe().customers.retrieve(customerId);
    if (!customer || customer.deleted) {
      return false;
    }
    const customerUserId = customer.metadata?.userId;
    if (customerUserId) {
      return !!owner.userId && customerUserId === owner.userId;
    }
    if (!owner.userEmail || !customer.email) {
      return false;
    }
    return customer.email.toLowerCase() === owner.userEmail.toLowerCase();
  } catch {
    return false;
  }
}

// True when the payment method is attached to a customer the person owns.
export async function ownsPaymentMethod(paymentMethodId: unknown, owner: Owner): Promise<boolean> {
  if (typeof paymentMethodId !== 'string' || !paymentMethodId) {
    return false;
  }
  try {
    const paymentMethod = await stripe().paymentMethods.retrieve(paymentMethodId);
    const customerId = typeof paymentMethod.customer === 'string'
      ? paymentMethod.customer
      : paymentMethod.customer?.id;
    return ownsCustomer(customerId, owner);
  } catch {
    return false;
  }
}

// The existing Stripe customer of the signed-in person, or null when there is
// none. Looks up metadata.userId first, then email; an email match whose
// metadata.userId names another user is never returned.
export async function findOwnCustomerId(owner: Owner): Promise<string | null> {
  if (owner.userId) {
    const byUser = await stripe().customers.search({
      query: `metadata['userId']:'${stripeSearchValue(owner.userId)}'`,
      limit: 1,
    });
    const found = byUser.data[0];
    if (found) {
      return found.id;
    }
  }
  if (!owner.userEmail) {
    return null;
  }
  const byEmail = await stripe().customers.search({
    query: `email:'${stripeSearchValue(owner.userEmail)}'`,
    limit: 10,
  });
  const match = byEmail.data.find((customer) => {
    const customerUserId = customer.metadata?.userId;
    return !customerUserId || (!!owner.userId && customerUserId === owner.userId);
  });
  return match?.id ?? null;
}
