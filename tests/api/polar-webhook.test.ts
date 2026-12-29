import { describe, it, expect, vi, beforeEach } from 'vitest';
import { chain } from '../helpers/db-mock';

vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
const db = vi.hoisted(() => ({ insert: vi.fn(), update: vi.fn() }));
vi.mock('@/db/drizzle', () => ({ db }));

const { polarWebhooks, MockPolarWebhookUnknownTypeError } = vi.hoisted(() => {
  class MockPolarWebhookUnknownTypeError extends Error {}
  return {
    MockPolarWebhookUnknownTypeError,
    polarWebhooks: {
      validateEvent: vi.fn(),
      PolarWebhookUnknownTypeError: MockPolarWebhookUnknownTypeError,
    },
  };
});

vi.mock('@/lib/polar', () => ({
  polarWebhooks,
  getPlanFromProductId: (id: string) => (id === 'prod_studio' ? 'studio' : id === 'prod_pro' ? 'pro' : 'free'),
}));

import * as Sentry from '@sentry/nextjs';
import { POST } from '@/app/api/polar/webhook/route';

const req = (withHeaders = true) =>
  new Request('http://t/api/polar/webhook', {
    method: 'POST',
    body: '{}',
    headers: withHeaders
      ? {
          'webhook-id': 'wh_1',
          'webhook-timestamp': '1700000000',
          'webhook-signature': 'v1,abc',
        }
      : {},
  });

const activeEvent = {
  type: 'subscription.active',
  data: {
    id: 'sub_1',
    customer_id: 'cust_1',
    product_id: 'prod_studio',
    status: 'active',
    current_period_end: '2027-01-24T00:00:00Z',
    metadata: { workspaceId: 'ws_1' },
  },
};

const revokedEvent = {
  type: 'subscription.revoked',
  data: {
    id: 'sub_1',
    customer_id: 'cust_1',
    product_id: 'prod_studio',
    status: 'canceled',
    metadata: {},
  },
};

beforeEach(() => vi.clearAllMocks());

describe('POST /api/polar/webhook', () => {
  it('rejects a request without webhook headers, without reporting to Sentry', async () => {
    expect((await POST(req(false))).status).toBe(400);
    expect(Sentry.captureMessage).not.toHaveBeenCalled();
  });

  it('reports bad signatures as one grouped warning', async () => {
    polarWebhooks.validateEvent.mockRejectedValue(new Error('Invalid signature'));
    expect((await POST(req())).status).toBe(403);
    expect(Sentry.captureMessage).toHaveBeenCalledWith(
      'Polar webhook signature verification failed',
      expect.objectContaining({ level: 'warning', fingerprint: ['polar-webhook-signature'] }),
    );
  });

  it('acknowledges unknown event types with 200', async () => {
    polarWebhooks.validateEvent.mockRejectedValue(new MockPolarWebhookUnknownTypeError('unknown'));
    expect((await POST(req())).status).toBe(200);
    expect(Sentry.captureMessage).not.toHaveBeenCalled();
  });

  it('upserts an active subscription by workspaceId and answers 200', async () => {
    polarWebhooks.validateEvent.mockResolvedValue(activeEvent);
    const onConflictDoUpdate = vi.fn(async () => undefined);
    db.insert.mockReturnValue({ values: vi.fn(() => ({ onConflictDoUpdate })) });
    expect((await POST(req())).status).toBe(200);
    expect(db.insert).toHaveBeenCalledOnce();
    expect(onConflictDoUpdate).toHaveBeenCalledOnce();
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });

  it('clears a revoked subscription and answers 200', async () => {
    polarWebhooks.validateEvent.mockResolvedValue(revokedEvent);
    db.update.mockReturnValue(chain(undefined));
    expect((await POST(req())).status).toBe(200);
    expect(db.update).toHaveBeenCalledOnce();
  });

  it('reports a failing handler with the event and answers 500 so Polar retries', async () => {
    polarWebhooks.validateEvent.mockResolvedValue(revokedEvent);
    const boom = new Error('db down');
    db.update.mockImplementation(() => {
      throw boom;
    });
    expect((await POST(req())).status).toBe(500);
    expect(Sentry.captureException).toHaveBeenCalledWith(boom, {
      tags: { area: 'polar-webhook', polar_event_type: 'subscription.revoked' },
      extra: { webhookId: 'wh_1' },
    });
  });
});
