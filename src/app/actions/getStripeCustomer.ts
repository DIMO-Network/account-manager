'use server';

import { getUser } from '@/libs/DAL';
import { updateSessionData } from '@/libs/Session';
import { stripe } from '@/libs/Stripe';
import { findOwnCustomerId } from '@/libs/StripeOwnership';

export async function getOrCreateStripeCustomer(): Promise<{
  success: boolean;
  customerId?: string;
  error?: string;
}> {
  try {
    const user = await getUser();

    if (!user) {
      return { success: false, error: 'User not authenticated' };
    }

    const userEmail = user.email;

    // Check if we already have a customer ID stored in session
    const existingCustomerId: string | undefined = user.stripeCustomerId;

    if (existingCustomerId) {
      // Verify the customer still exists in Stripe
      try {
        await stripe().customers.retrieve(existingCustomerId);
        return { success: true, customerId: existingCustomerId };
      } catch (error) {
        console.warn('Stored customer ID not found in Stripe, will create new one:', error);
      }
    }

    // Find this person's existing customer (by user ID, then by email)
    const ownCustomerId = await findOwnCustomerId({ userId: user.id, userEmail });

    let customerId: string;

    if (ownCustomerId) {
      customerId = ownCustomerId;
    } else {
      // Create new customer with unique request ID to prevent duplicates
      const requestId = `create_customer_${user.id}_${userEmail}`;
      const customer = await stripe().customers.create({
        email: userEmail,
        metadata: {
          userId: user.id,
          authType: 'dimoJWT',
        },
      }, {
        idempotencyKey: requestId,
      });
      customerId = customer.id;
    }

    // Store customer ID in session for future use
    await updateSessionData({ stripeCustomerId: customerId });

    return { success: true, customerId };
  } catch (error) {
    console.error('Error getting/creating Stripe customer:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}
