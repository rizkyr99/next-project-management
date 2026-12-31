import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { WorkspaceAvatar } from '@/components/workspace-avatar';
import { getSession } from '@/lib/auth-session';
import { listPendingInvitesForUser } from '@/lib/invites';
import { InviteResponse } from '@/features/workspaces/components/invite-response';

export const metadata: Metadata = { title: 'Invites' };

/** Every pending invite for the signed-in user's email. In-app notifications link here. */
export default async function InvitesPage() {
  const session = await getSession();
  if (!session) redirect('/login?callbackURL=%2Finvites');

  const invites = await listPendingInvitesForUser(session.user);

  if (invites.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No pending invites</CardTitle>
          <CardDescription>
            {session.user.emailVerified
              ? `When someone invites ${session.user.email} to a workspace, it shows up here.`
              : 'Got an invite? Open the link in the invite email to join.'}
          </CardDescription>
        </CardHeader>
        <CardFooter>
          <Button asChild variant='outline'>
            <Link href='/'>Go to Tide</Link>
          </Button>
        </CardFooter>
      </Card>
    );
  }

  return (
    <div className='space-y-4'>
      <h1 className='text-xl font-semibold text-center'>
        You have {invites.length} pending {invites.length === 1 ? 'invite' : 'invites'}
      </h1>
      {invites.map((invite) => (
        <Card key={invite.id}>
          <CardHeader>
            <WorkspaceAvatar name={invite.workspaceName} image={invite.workspaceImage} className='mb-2 size-10' />
            <CardTitle>{invite.workspaceName}</CardTitle>
            <CardDescription>
              {invite.inviterName ?? 'Someone'} invited you as{' '}
              {invite.role === 'admin' ? 'an admin' : 'a member'}.
            </CardDescription>
          </CardHeader>
          <CardFooter>
            <InviteResponse inviteRef={{ inviteId: invite.id }} workspaceName={invite.workspaceName} />
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}
