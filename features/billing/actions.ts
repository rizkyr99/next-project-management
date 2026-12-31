'use server';

import { AuthzError, requireSession, runAction } from '@/lib/authz';

import { db } from '@/db/drizzle';
import { member, subscription, workspace } from '@/db/schema';
import { PLAN_DETAILS, type PaidPlanName } from '@/lib/plans';
import { getProductIdForPlan, isPolarCustomerId, polar } from '@/lib/polar';
import { prepaidOffAt } from '@/lib/prepaid';
import { getWorkspacePlanState } from '@/lib/subscription';
import { and, eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';

const paidPlanSchema = z.enum(['pro', 'studio']).default('pro');

function getAppUrl(requestHeaders: Headers): string {
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL;
  const host = requestHeaders.get('host') ?? 'localhost:3000';
  const proto = requestHeaders.get('x-forwarded-proto') ?? 'http';
  return `${proto}://${host}`;
}

/** The workspace (by slug), if the caller owns it: only owners handle billing. */
async function requireOwner(workspaceSlug: string) {
  const session = await requireSession();
  const [ws] = await db
    .select({ id: workspace.id, name: workspace.name, slug: workspace.slug })
    .from(workspace)
    .innerJoin(member, and(eq(member.workspaceId, workspace.id), eq(member.userId, session.user.id)))
    .where(and(eq(workspace.slug, z.string().min(1).max(100).parse(workspaceSlug)), eq(member.role, 'owner')))
    .limit(1);
  if (!ws) throw new AuthzError();
  return { session, workspace: ws };
}

const billingUrl = (appUrl: string, slug: string) => `${appUrl}/workspaces/${slug}/settings?tab=billing`;

/**
 * Upgrade a workspace to Pro or Studio via Polar Checkout (flat monthly
 * per-workspace pricing). If the workspace already has an active Polar
 * subscription on the other paid tier, updates its product in place with
 * proration.
 */
export async function createCheckoutSession(workspaceSlug: string, targetPlan: PaidPlanName = 'pro') {
  return runAction('Could not start checkout. Please try again.', async () => {
    const plan = paidPlanSchema.parse(targetPlan);
    const requestHeaders = await headers();
    const { session, workspace: ws } = await requireOwner(workspaceSlug);
    const state = await getWorkspacePlanState(ws.id);
    if ((state.paid || state.overridden) && state.plan === plan) {
      return { error: `This workspace is already on ${PLAN_DETAILS[plan].name}.` };
    }

    // One way of paying at a time, so nobody pays twice for the same days.
    if (state.prepaid) {
      const offOn = prepaidOffAt(state.prepaid.endsAt).toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
      return { error: `This workspace’s plan is prepaid and stays on until ${offOn}. You can switch to card after that.` };
    }

    const productId = getProductIdForPlan(plan);
    if (!productId) return { error: 'Upgrades aren’t set up yet.' };

    const appUrl = getAppUrl(requestHeaders);
    const [existing] = await db
      .select({
        polarCustomerId: subscription.polarCustomerId,
        polarSubscriptionId: subscription.polarSubscriptionId,
      })
      .from(subscription)
      .where(eq(subscription.workspaceId, ws.id))
      .limit(1);

    // Already paying for a different tier: switch product and charge the prorated difference immediately.
    if (state.paid && existing?.polarSubscriptionId) {
      await polar.subscriptions.update(existing.polarSubscriptionId, {
        product_id: productId,
        proration_behavior: 'invoice',
      });
      await db
        .update(subscription)
        .set({ polarProductId: productId, plan, updatedAt: new Date() })
        .where(eq(subscription.workspaceId, ws.id));
      revalidatePath(`/workspaces/${ws.slug}`, 'layout');
      redirect(`${billingUrl(appUrl, ws.slug)}&upgraded=true`);
      return;
    }

    const polarCustomerId = isPolarCustomerId(existing?.polarCustomerId) ? existing.polarCustomerId : null;
    const checkout = await polar.checkouts.create({
      products: [productId],
      ...(polarCustomerId
        ? { customer_id: polarCustomerId }
        : {
            external_customer_id: ws.id,
            customer_email: session.user.email,
            customer_name: ws.name,
            customer_metadata: { workspaceId: ws.id, ownerUserId: session.user.id },
          }),
      metadata: { workspaceId: ws.id, plan },
      success_url: `${billingUrl(appUrl, ws.slug)}&success=true`,
      return_url: `${billingUrl(appUrl, ws.slug)}&canceled=true`,
    });

    if (!checkout.url) {
      return { error: 'Failed to create checkout session' };
    }

    redirect(checkout.url);
  });
}

/** Polar's customer portal for a workspace: payment method, invoices, cancelling. Owner only. */
export async function createPortalSession(workspaceSlug: string) {
  return runAction('Could not open the billing portal. Please try again.', async () => {
    const requestHeaders = await headers();
    const { workspace: ws } = await requireOwner(workspaceSlug);
    const appUrl = getAppUrl(requestHeaders);

    const [sub] = await db
      .select({ polarCustomerId: subscription.polarCustomerId })
      .from(subscription)
      .where(eq(subscription.workspaceId, ws.id))
      .limit(1);
    if (!isPolarCustomerId(sub?.polarCustomerId)) {
      return { error: 'No billing account found' };
    }

    const portalSession = await polar.customerSessions.create({
      customer_id: sub.polarCustomerId,
      return_url: billingUrl(appUrl, ws.slug),
    });

    redirect(portalSession.customer_portal_url);
  });
}
