import { describe, it, expect, vi, beforeEach } from 'vitest';
import { chain } from '../../helpers/db-mock';

const db = vi.hoisted(() => ({ select: vi.fn(), update: vi.fn() }));
const polar = vi.hoisted(() => ({
  checkouts: { create: vi.fn() },
  customerSessions: { create: vi.fn() },
  subscriptions: { update: vi.fn() },
}));

vi.mock('@/db/drizzle', () => ({ db }));
vi.mock('@/lib/auth', () => ({ auth: { api: { getSession: vi.fn() } } }));
vi.mock('@/lib/polar', () => ({
  polar,
  getProductIdForPlan: (plan: 'pro' | 'studio') => (plan === 'studio' ? 'prod_studio' : 'prod_pro'),
  isPolarCustomerId: (id: string | null | undefined) =>
    typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id),
}));
vi.mock('@/lib/subscription', () => ({ getWorkspacePlanState: vi.fn() }));

import { auth } from '@/lib/auth';
import { getWorkspacePlanState } from '@/lib/subscription';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createCheckoutSession, createPortalSession } from '@/features/billing/actions';

const session = { user: { id: 'user-1', name: 'Alice', email: 'alice@example.com' } };
const EXPIRED = { error: 'Your session has expired. Log in again to continue.' };
const ws = { id: 'ws-1', name: 'Northwind', slug: 'northwind' };

const POLAR_CUST_ID = '11111111-1111-4111-8111-111111111111';

beforeEach(() => {
  vi.resetAllMocks();
  delete process.env.NEXT_PUBLIC_APP_URL;
  vi.mocked(headers).mockResolvedValue(new Headers({ host: 'tide.test', 'x-forwarded-proto': 'https' }) as never);
  vi.mocked(auth.api.getSession).mockResolvedValue(session as never);
  vi.mocked(getWorkspacePlanState).mockResolvedValue({
    plan: 'free',
    paid: false,
    paidWith: null,
    prepaid: null,
    overridden: false,
    overrideEndsAt: null,
    overrideNote: null,
    onTrial: false,
    trialEndsAt: null,
  });
  db.update.mockReturnValue(chain(undefined));
});

describe('createCheckoutSession (Polar flat per workspace)', () => {
  it('needs a session', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null);
    expect(await createCheckoutSession('northwind', 'pro')).toEqual(EXPIRED);
    expect(polar.checkouts.create).not.toHaveBeenCalled();
  });

  it('is for the owner only', async () => {
    db.select.mockReturnValueOnce(chain([]));
    expect(await createCheckoutSession('northwind', 'pro')).toEqual({ error: 'Not found.' });
    expect(polar.checkouts.create).not.toHaveBeenCalled();
  });

  it('creates a Polar checkout for Pro reusing the existing customer', async () => {
    db.select
      .mockReturnValueOnce(chain([ws]))
      .mockReturnValueOnce(chain([{ polarCustomerId: POLAR_CUST_ID, polarSubscriptionId: null }]));
    polar.checkouts.create.mockResolvedValue({ url: 'https://checkout.polar.test/s' });

    await createCheckoutSession('northwind', 'pro');

    expect(polar.checkouts.create).toHaveBeenCalledWith({
      products: ['prod_pro'],
      customer_id: POLAR_CUST_ID,
      metadata: { workspaceId: 'ws-1', plan: 'pro' },
      success_url: 'https://tide.test/workspaces/northwind/settings?tab=billing&success=true',
      return_url: 'https://tide.test/workspaces/northwind/settings?tab=billing&canceled=true',
    });
    expect(redirect).toHaveBeenCalledWith('https://checkout.polar.test/s');
  });

  it('ignores legacy Stripe cus_ IDs and falls back to external_customer_id', async () => {
    db.select
      .mockReturnValueOnce(chain([ws]))
      .mockReturnValueOnce(chain([{ polarCustomerId: 'cus_legacy123', polarSubscriptionId: null }]));
    polar.checkouts.create.mockResolvedValue({ url: 'https://checkout.polar.test/legacy' });

    await createCheckoutSession('northwind', 'pro');

    expect(polar.checkouts.create).toHaveBeenCalledWith(
      expect.objectContaining({
        external_customer_id: 'ws-1',
        customer_email: 'alice@example.com',
      }),
    );
    expect(redirect).toHaveBeenCalledWith('https://checkout.polar.test/legacy');
  });

  it('passes external_customer_id for a first-time Studio checkout', async () => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://app.tide.test';
    db.select.mockReturnValueOnce(chain([ws])).mockReturnValueOnce(chain([]));
    polar.checkouts.create.mockResolvedValue({ url: 'https://checkout.polar.test/n' });

    await createCheckoutSession('northwind', 'studio');

    expect(polar.checkouts.create).toHaveBeenCalledWith({
      products: ['prod_studio'],
      external_customer_id: 'ws-1',
      customer_email: 'alice@example.com',
      customer_name: 'Northwind',
      customer_metadata: { workspaceId: 'ws-1', ownerUserId: 'user-1' },
      metadata: { workspaceId: 'ws-1', plan: 'studio' },
      success_url: 'https://app.tide.test/workspaces/northwind/settings?tab=billing&success=true',
      return_url: 'https://app.tide.test/workspaces/northwind/settings?tab=billing&canceled=true',
    });
    expect(redirect).toHaveBeenCalledWith('https://checkout.polar.test/n');
  });

  it('says so when the workspace is already on the requested paid plan', async () => {
    db.select.mockReturnValueOnce(chain([ws]));
    vi.mocked(getWorkspacePlanState).mockResolvedValue({
      plan: 'pro',
      paid: true,
      paidWith: 'polar',
      prepaid: null,
      overridden: false,
      overrideEndsAt: null,
      overrideNote: null,
      onTrial: false,
      trialEndsAt: null,
    });
    expect(await createCheckoutSession('northwind', 'pro')).toEqual({ error: 'This workspace is already on Pro.' });
    expect(polar.checkouts.create).not.toHaveBeenCalled();
  });

  it.each(['prepaid', 'polar'] as const)('does not start or change a card plan while prepaid time is on (paid with %s)', async (paidWith) => {
    db.select.mockReturnValueOnce(chain([ws]));
    vi.mocked(getWorkspacePlanState).mockResolvedValue({
      plan: 'pro',
      paid: true,
      paidWith,
      prepaid: { plan: 'pro', endsAt: new Date('2027-03-05T12:00:00Z') },
      overridden: false,
      overrideEndsAt: null,
      overrideNote: null,
      onTrial: false,
      trialEndsAt: null,
    });
    expect(await createCheckoutSession('northwind', 'studio')).toEqual({
      error: 'This workspace’s plan is prepaid and stays on until March 8, 2027. You can switch to card after that.',
    });
    expect(polar.checkouts.create).not.toHaveBeenCalled();
    expect(polar.subscriptions.update).not.toHaveBeenCalled();
  });

  it('prevents duplicate checkout when comped on the requested plan', async () => {
    db.select.mockReturnValueOnce(chain([ws]));
    vi.mocked(getWorkspacePlanState).mockResolvedValue({
      plan: 'studio',
      paid: false,
      paidWith: null,
      prepaid: null,
      overridden: true,
      overrideEndsAt: null,
      overrideNote: 'Internal',
      onTrial: false,
      trialEndsAt: null,
    });
    expect(await createCheckoutSession('northwind', 'studio')).toEqual({ error: 'This workspace is already on Studio.' });
    expect(polar.checkouts.create).not.toHaveBeenCalled();
  });

  it('switches an existing paid Pro subscription to Studio in place with immediate invoice proration', async () => {
    vi.mocked(getWorkspacePlanState).mockResolvedValue({
      plan: 'pro',
      paid: true,
      paidWith: 'polar',
      prepaid: null,
      overridden: false,
      overrideEndsAt: null,
      overrideNote: null,
      onTrial: false,
      trialEndsAt: null,
    });
    db.select
      .mockReturnValueOnce(chain([ws]))
      .mockReturnValueOnce(chain([{ polarCustomerId: POLAR_CUST_ID, polarSubscriptionId: 'sub_1' }]));
    polar.subscriptions.update.mockResolvedValue({ id: 'sub_1' });

    await createCheckoutSession('northwind', 'studio');

    expect(polar.subscriptions.update).toHaveBeenCalledWith('sub_1', {
      product_id: 'prod_studio',
      proration_behavior: 'invoice',
    });
    expect(polar.checkouts.create).not.toHaveBeenCalled();
    expect(redirect).toHaveBeenCalledWith('https://tide.test/workspaces/northwind/settings?tab=billing&upgraded=true');
  });

  it('lets a workspace on its trial upgrade (a trial isn’t a subscription)', async () => {
    vi.mocked(getWorkspacePlanState).mockResolvedValue({
      plan: 'studio',
      paid: false,
      paidWith: null,
      prepaid: null,
      overridden: false,
      overrideEndsAt: null,
      overrideNote: null,
      onTrial: true,
      trialEndsAt: new Date(Date.now() + 86_400_000),
    });
    db.select.mockReturnValueOnce(chain([ws])).mockReturnValueOnce(chain([]));
    polar.checkouts.create.mockResolvedValue({ url: 'https://checkout.polar.test/t' });
    await createCheckoutSession('northwind', 'studio');
    expect(redirect).toHaveBeenCalledWith('https://checkout.polar.test/t');
  });

  it('reports a checkout without a URL, and Polar failures, kindly', async () => {
    db.select.mockReturnValueOnce(chain([ws])).mockReturnValueOnce(chain([]));
    polar.checkouts.create.mockResolvedValueOnce({ url: null });
    expect(await createCheckoutSession('northwind', 'pro')).toEqual({ error: 'Failed to create checkout session' });

    db.select.mockReturnValueOnce(chain([ws])).mockReturnValueOnce(chain([]));
    polar.checkouts.create.mockRejectedValueOnce(new Error('polar down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await createCheckoutSession('northwind', 'pro')).toEqual({ error: 'Could not start checkout. Please try again.' });
    expect(redirect).not.toHaveBeenCalled();
  });
});

describe('createPortalSession', () => {
  it('needs a session, and ownership', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValueOnce(null);
    expect(await createPortalSession('northwind')).toEqual(EXPIRED);
    db.select.mockReturnValueOnce(chain([]));
    expect(await createPortalSession('northwind')).toEqual({ error: 'Not found.' });
  });

  it('needs a billing account', async () => {
    db.select.mockReturnValueOnce(chain([ws])).mockReturnValueOnce(chain([]));
    expect(await createPortalSession('northwind')).toEqual({ error: 'No billing account found' });
    expect(polar.customerSessions.create).not.toHaveBeenCalled();
  });

  it('redirects to the Polar customer portal, returning to the workspace’s billing tab', async () => {
    db.select.mockReturnValueOnce(chain([ws])).mockReturnValueOnce(chain([{ polarCustomerId: POLAR_CUST_ID }]));
    polar.customerSessions.create.mockResolvedValue({ customer_portal_url: 'https://portal.polar.test/p' });
    await createPortalSession('northwind');
    expect(polar.customerSessions.create).toHaveBeenCalledWith({
      customer_id: POLAR_CUST_ID,
      return_url: 'https://tide.test/workspaces/northwind/settings?tab=billing',
    });
    expect(redirect).toHaveBeenCalledWith('https://portal.polar.test/p');
  });
});
