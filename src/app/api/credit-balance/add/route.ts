import type { NextRequest } from 'next/server';
import type {
  CreditBalanceError,
  CreditBalanceRequest,
  CreditBalanceResponse,
  TransactionValidationError,
  TransactionValidationResponse,
} from '@/types/credit-balance';
import { NextResponse } from 'next/server';
import { getUser } from '@/libs/DAL';
import { stripe } from '@/libs/Stripe';
import { findOwnCustomerId } from '@/libs/StripeOwnership';

// API endpoint for adding credit balance from DIMO token conversions
// Requires a transaction hash to validate the blockchain transaction
export async function POST(request: NextRequest) {
  try {
    const user = await getUser();

    if (!user) {
      return NextResponse.json<CreditBalanceError>({
        error: 'User not authenticated',
      }, { status: 401 });
    }

    const body: CreditBalanceRequest = await request.json();
    const { amount, currency = 'usd', description, metadata, txHash } = body;

    if (!amount || typeof amount !== 'number') {
      console.error('Invalid amount received:', { amount, type: typeof amount });
      return NextResponse.json<CreditBalanceError>({
        error: 'Amount is required and must be a number',
      }, { status: 400 });
    }

    // Transaction hash is required for DIMO token conversions
    if (!txHash) {
      return NextResponse.json<CreditBalanceError>({
        error: 'Transaction hash is required for DIMO token conversions',
      }, { status: 400 });
    }

    // Validate the transaction and get the actual amount to credit
    const validationResponse = await fetch(`${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/transaction/validate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': request.headers.get('cookie') || '',
      },
      body: JSON.stringify({ txHash }),
    });

    if (!validationResponse.ok) {
      const errorData: TransactionValidationError = await validationResponse.json();
      return NextResponse.json<CreditBalanceError>({
        error: 'Transaction validation failed',
        details: errorData.error,
        alreadyProcessed: errorData.alreadyProcessed,
      }, { status: validationResponse.status });
    }

    const validationData: TransactionValidationResponse = await validationResponse.json();

    // Use the validated USD value from the blockchain transaction
    // This ensures we credit the user for the actual DIMO amount they transferred
    const creditAmountInCents = Math.round(validationData.usdValue * 100);

    // Get or find Stripe customer ID

    const ownCustomerId = user.stripeCustomerId
      || await findOwnCustomerId({ userId: user.id, userEmail: user.email });

    if (!ownCustomerId) {
      console.error('No Stripe customer found for user:', user.id);
      return NextResponse.json<CreditBalanceError>({
        error: 'No Stripe customer found',
      }, { status: 400 });
    }

    const customerId = ownCustomerId;

    // Create a credit balance transaction (negative amount = credit to customer)
    const balanceTransaction = await stripe().customers.createBalanceTransaction(
      customerId,
      {
        amount: -Math.abs(creditAmountInCents), // Use validated amount from blockchain or request amount
        currency: currency.toLowerCase(),
        description: typeof description === 'string' ? description.slice(0, 200) : 'DIMO token conversion credit',
        // Client metadata goes first so it can never replace source or
        // transactionHash: the replay check reads those two keys.
        metadata: {
          ...(metadata && typeof metadata === 'object' ? metadata : {}),
          source: 'dimo_conversion',
          transactionHash: txHash,
        },
      },
      // One credit per transaction across all customers, also when requests race.
      { idempotencyKey: `dimo_conversion_${String(txHash).toLowerCase()}` },
    );

    return NextResponse.json<CreditBalanceResponse>({
      success: true,
      transactionId: balanceTransaction.id,
      amount: Math.abs(creditAmountInCents),
      currency: balanceTransaction.currency,
    });
  } catch (error) {
    console.error('Error adding credit balance:', error);
    return NextResponse.json<CreditBalanceError>(
      { error: error instanceof Error ? error.message : 'Failed to add credit balance' },
      { status: 500 },
    );
  }
}
