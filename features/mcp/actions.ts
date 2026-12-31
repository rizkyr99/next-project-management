'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { AuthzError, requireSession, runAction } from '@/lib/authz';
import { disconnectConnectedApp } from './connected-apps';
import { answerConsentRequest } from './consent';

const answerSchema = z.object({
  consentCode: z.string().min(1).max(200),
  allow: z.boolean(),
});

/** Allow or Cancel on the "Allow this app?" page. Returns where to go next. */
export async function answerAppRequest(values: z.infer<typeof answerSchema>) {
  return runAction('Failed to answer the request.', async () => {
    const session = await requireSession();
    const { consentCode, allow } = answerSchema.parse(values);
    const returnUrl = await answerConsentRequest(consentCode, session.user.id, allow);
    if (!returnUrl) {
      throw new AuthzError('This request has expired. Go back to the app and connect again.');
    }
    return { returnUrl };
  });
}

const disconnectSchema = z.object({ clientId: z.string().min(1).max(200) });

/** Disconnect on the account page. Doing it twice is fine. */
export async function disconnectApp(values: z.infer<typeof disconnectSchema>) {
  return runAction('Failed to disconnect the app.', async () => {
    const session = await requireSession();
    const { clientId } = disconnectSchema.parse(values);
    await disconnectConnectedApp(session.user.id, clientId);
    revalidatePath('/workspaces/[workspaceSlug]/account', 'page');
    return { success: true };
  });
}
