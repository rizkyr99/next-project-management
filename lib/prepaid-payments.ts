import 'server-only';
import { db } from '@/db/drizzle';
import { prepaidPayment, workspace } from '@/db/schema';
import { eq, sql } from 'drizzle-orm';
import { isPaidPlan, type PaidPlanName } from './plans';
import { extendPrepaid, PREPAID_MONTHS, prepaidPriceIdr, type Prepaid, type PrepaidMonths } from './prepaid';

/**
 * Starts a prepaid payment at today's price. The returned ID is the order ID
 * the payment provider gets, and how its notifications find this row.
 */
export async function createPrepaidPayment(input: {
  workspaceId: string;
  userId: string;
  plan: PaidPlanName;
  months: PrepaidMonths;
}): Promise<{ id: string; amountIdr: number }> {
  const [row] = await db
    .insert(prepaidPayment)
    .values({ ...input, provider: 'midtrans', amountIdr: prepaidPriceIdr(input.plan, input.months) })
    .returning({ id: prepaidPayment.id, amountIdr: prepaidPayment.amountIdr });
  return row;
}

export type ApplyPaymentResult =
  /** The plan was extended. */
  | { outcome: 'applied'; prepaid: Prepaid }
  /** Counted before (a repeated notification), or refunded: nothing changed. */
  | { outcome: 'already' }
  /** Not a payment of ours. */
  | { outcome: 'unknown' }
  /** The amount received isn't the price; nothing changed. */
  | { outcome: 'wrong_amount'; expected: number }
  /** Paid, but the workspace was deleted meanwhile: refund it. */
  | { outcome: 'no_workspace' };

const ATTEMPTS = 5;

/**
 * Marks a payment paid and extends its workspace's plan. Call it only with
 * what the provider's API says, not with the body of a notification.
 *
 * Safe to call again, and at the same time, for one payment: both rows change
 * in one statement, and only if the plan is still what the new end date was
 * worked out from. If another payment got in first, it's worked out again.
 * A payment that had expired here but was paid after all still counts.
 */
export async function applyPrepaidPayment(
  paymentId: string,
  received: { amountIdr: number; transactionId: string; method: string | null; paidAt: Date },
): Promise<ApplyPaymentResult> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const [row] = await db
      .select({
        status: prepaidPayment.status,
        plan: prepaidPayment.plan,
        months: prepaidPayment.months,
        amountIdr: prepaidPayment.amountIdr,
        workspaceId: workspace.id,
        currentPlan: workspace.prepaidPlan,
        currentEndsAt: workspace.prepaidEndsAt,
        trialEndsAt: workspace.trialEndsAt,
      })
      .from(prepaidPayment)
      .leftJoin(workspace, eq(workspace.id, prepaidPayment.workspaceId))
      .where(eq(prepaidPayment.id, paymentId))
      .limit(1);
    const months = PREPAID_MONTHS.find((m) => m === row?.months);
    if (!row || !isPaidPlan(row.plan) || !months) return { outcome: 'unknown' };
    if (row.status === 'paid' || row.status === 'refunded') return { outcome: 'already' };
    if (row.amountIdr !== received.amountIdr) return { outcome: 'wrong_amount', expected: row.amountIdr };
    if (!row.workspaceId) return { outcome: 'no_workspace' };

    const next = extendPrepaid(
      { plan: row.currentPlan, endsAt: row.currentEndsAt, trialEndsAt: row.trialEndsAt },
      { plan: row.plan, months },
      received.paidAt,
    );
    const endsAt = next.endsAt.toISOString();
    const done = await db.execute<{ id: string }>(sql`
      with extended as (
        update workspace
        set prepaid_plan = ${next.plan}, prepaid_ends_at = ${endsAt}::timestamptz, updated_at = now()
        where id = ${row.workspaceId}
          and prepaid_plan is not distinct from ${row.currentPlan}
          and date_trunc('milliseconds', prepaid_ends_at) is not distinct from ${row.currentEndsAt?.toISOString() ?? null}::timestamptz
          and exists (
            select 1 from prepaid_payment p where p.id = ${paymentId} and p.status not in ('paid', 'refunded')
          )
        returning id
      )
      update prepaid_payment
      set status = 'paid',
          transaction_id = ${received.transactionId},
          method = ${received.method},
          paid_at = ${received.paidAt.toISOString()}::timestamptz,
          plan_ends_at = ${endsAt}::timestamptz,
          updated_at = now()
      where id = ${paymentId} and exists (select 1 from extended)
      returning id
    `);
    if (done.rows.length > 0) return { outcome: 'applied', prepaid: next };
  }
  throw new Error(`Prepaid payment ${paymentId} could not be applied: the plan kept changing`);
}
