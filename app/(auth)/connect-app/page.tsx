import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { Check, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SwitchAccountButton } from '@/features/workspaces/components/invite-response';
import { getConsentRequest } from '@/features/mcp/consent';
import { auth } from '@/lib/auth';
import { CONSENT_PAGE, type ReturnDestination } from '@/lib/oauth-consent';
import AuthPageContainer from '../components/auth-page-container';
import { ConsentButtons } from './consent-buttons';

export const metadata: Metadata = { title: 'Allow this app?', robots: { index: false } };

const CAN = [
  'See the workspaces, projects, tasks and comments you can see',
  'See the names, email addresses and roles of the people in them',
  'Create, change and move projects and tasks, and comment as you',
  'Delete tasks, columns, labels and milestones where your role allows it',
];
const CANNOT = ['Change your password, billing or workspace members'];

function destinationText({ kind, label }: ReturnDestination) {
  if (kind === 'device') return <>an app running on this device (<Address>{label}</Address>)</>;
  if (kind === 'app') return <>an app installed on this device (<Address>{label}</Address>)</>;
  return <Address>{label}</Address>;
}

function Address({ children }: { children: React.ReactNode }) {
  return <span className='font-medium text-foreground break-all'>{children}</span>;
}

export default async function ConnectAppPage({
  searchParams,
}: {
  searchParams: Promise<{ consent_code?: string | string[] }>;
}) {
  const { consent_code: raw } = await searchParams;
  const consentCode = typeof raw === 'string' ? raw : '';
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    redirect(`/login?callbackURL=${encodeURIComponent(`${CONSENT_PAGE}?consent_code=${consentCode}`)}`);
  }

  const request = await getConsentRequest(consentCode, session.user.id);

  if (!request) {
    return (
      <AuthPageContainer>
        <Wordmark />
        <div className='space-y-2 text-center'>
          <h1 className='text-xl font-bold'>This request can’t be used</h1>
          <p className='text-sm text-muted-foreground'>
            It has expired, was already answered, or was started from another Tide account. To connect, go
            back to the app and connect again.
          </p>
        </div>
        <div className='flex justify-center'>
          <Button asChild variant='outline'>
            <Link href='/home'>Open Tide</Link>
          </Button>
        </div>
      </AuthPageContainer>
    );
  }

  return (
    <AuthPageContainer>
      <Wordmark />
      <h1 className='text-xl font-bold text-center text-balance break-words'>
        Allow “{request.appName}” to use your Tide account?
      </h1>

      <div className='flex items-center justify-between gap-3 rounded-md border px-3 py-2'>
        <div className='min-w-0 text-sm'>
          <p className='text-muted-foreground'>Signed in as</p>
          <p className='break-all font-medium'>{session.user.email}</p>
        </div>
        <SwitchAccountButton callbackURL={request.restartPath} />
      </div>

      <div className='space-y-3 rounded-md border px-3 py-3 text-sm'>
        <h2 className='font-medium'>It will be able to</h2>
        <ul className='space-y-2'>
          {CAN.map((text) => (
            <li key={text} className='flex gap-2'>
              <Check aria-hidden className='mt-0.5 size-4 shrink-0 text-primary dark:text-blue-400' />
              {text}
            </li>
          ))}
        </ul>
        <h2 className='font-medium'>It won’t be able to</h2>
        <ul className='space-y-2'>
          {CANNOT.map((text) => (
            <li key={text} className='flex gap-2'>
              <X aria-hidden className='mt-0.5 size-4 shrink-0 text-muted-foreground' />
              {text}
            </li>
          ))}
        </ul>
      </div>

      <p className='text-sm text-muted-foreground'>
        The app chose its own name, and Tide hasn’t checked it. Only allow it if you just started connecting it
        yourself. You’ll go back to {destinationText(request.destination)}. You can disconnect it at any time from your
        account page.
      </p>

      <ConsentButtons consentCode={consentCode} />
    </AuthPageContainer>
  );
}

function Wordmark() {
  return <div className='text-center text-4xl font-extrabold text-primary dark:text-blue-400'>tide</div>;
}
