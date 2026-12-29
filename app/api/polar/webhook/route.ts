import * as Sentry from '@sentry/nextjs';
import { db } from '@/db/drizzle';
import { subscription } from '@/db/schema';
import { getPlanFromProductId, polarWebhooks } from '@/lib/polar';
import { eq } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

type DbSubscriptionStatus =
  | 'active'
  | 'trialing'
  | 'past_due'
  | 'canceled'
  | 'incomplete'
  | 'unpaid';

function normalizeStatus(status: string): DbSubscriptionStatus {
  switch (status) {
    case 'active':
    case 'trialing':
    case 'past_due':
    case 'canceled':
    case 'incomplete':
    case 'unpaid':
      return status;
    default:
      return 'canceled';
  }
}

interface PolarSubPayload {
  id: string;
  customer_id: string;
  product_id: string;
  status: string;
  current_period_end?: string | null;
  metadata?: Record<string, unknown> | null;
  customer?: { external_id?: string | null } | null;
}

function resolveWorkspaceId(sub: PolarSubPayload): string | null {
  const fromMeta = sub.metadata?.workspaceId;
  if (typeof fromMeta === 'string' && fromMeta.trim()) return fromMeta.trim();
  const fromCustomer = sub.customer?.external_id;
  if (typeof fromCustomer === 'string' && fromCustomer.trim()) return fromCustomer.trim();
  return null;
}

export async function POST(req: Request) {
  const body = await req.text();
  const webhookId = req.headers.get('webhook-id');
  const webhookTimestamp = req.headers.get('webhook-timestamp');
  const webhookSignature = req.headers.get('webhook-signature');

  if (!webhookId || !webhookTimestamp || !webhookSignature) {
    return new Response('Missing webhook signature headers', { status: 400 });
  }

  let event: { type: string; data: unknown };

  try {
    event = await polarWebhooks.validateEvent(
      body,
      {
        'webhook-id': webhookId,
        'webhook-timestamp': webhookTimestamp,
        'webhook-signature': webhookSignature,
      },
      process.env.POLAR_WEBHOOK_SECRET!,
    );
  } catch (error) {
    if (error instanceof polarWebhooks.PolarWebhookUnknownTypeError) {
      return new Response(null, { status: 200 });
    }
    Sentry.captureMessage('Polar webhook signature verification failed', {
      level: 'warning',
      tags: { area: 'polar-webhook' },
      fingerprint: ['polar-webhook-signature'],
    });
    return new Response('Webhook signature verification failed', { status: 403 });
  }

  try {
    await handleEvent(event);
  } catch (error) {
    Sentry.captureException(error, {
      tags: { area: 'polar-webhook', polar_event_type: event.type },
      extra: { webhookId },
    });
    return new Response('Webhook handler failed', { status: 500 });
  }

  return new Response(null, { status: 200 });
}

async function handleEvent(event: { type: string; data: unknown }) {
  switch (event.type) {
    case 'subscription.created':
    case 'subscription.updated':
    case 'subscription.active':
    case 'subscription.uncanceled':
    case 'subscription.past_due':
    case 'subscription.canceled': {
      const sub = event.data as PolarSubPayload;
      const workspaceId = resolveWorkspaceId(sub);
      const status = normalizeStatus(sub.status);
      const plan = status === 'canceled' ? 'free' : getPlanFromProductId(sub.product_id);
      const periodEnd = sub.current_period_end ? new Date(sub.current_period_end) : null;
      const now = new Date();

      if (workspaceId) {
        await db
          .insert(subscription)
          .values({
            workspaceId,
            polarCustomerId: sub.customer_id,
            polarSubscriptionId: sub.id,
            polarProductId: sub.product_id,
            polarCurrentPeriodEnd: periodEnd,
            status,
            plan,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: subscription.workspaceId,
            set: {
              polarCustomerId: sub.customer_id,
              polarSubscriptionId: sub.id,
              polarProductId: sub.product_id,
              polarCurrentPeriodEnd: periodEnd,
              status,
              plan,
              updatedAt: now,
            },
          });
      } else {
        await db
          .update(subscription)
          .set({
            polarProductId: sub.product_id,
            polarCurrentPeriodEnd: periodEnd,
            status,
            plan,
            updatedAt: now,
          })
          .where(eq(subscription.polarSubscriptionId, sub.id));
      }
      break;
    }

    case 'subscription.revoked': {
      const sub = event.data as PolarSubPayload;
      const workspaceId = resolveWorkspaceId(sub);
      const clear = {
        polarSubscriptionId: null,
        polarProductId: null,
        polarCurrentPeriodEnd: null,
        status: 'canceled' as const,
        plan: 'free',
        updatedAt: new Date(),
      };
      if (workspaceId) {
        await db.update(subscription).set(clear).where(eq(subscription.workspaceId, workspaceId));
      } else {
        await db.update(subscription).set(clear).where(eq(subscription.polarSubscriptionId, sub.id));
      }
      break;
    }
  }
}
