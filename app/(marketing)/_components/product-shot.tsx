import approvalDark from '@/public/marketing/client-approval-dark.webp';
import approval from '@/public/marketing/client-approval.webp';
import clientBoardDark from '@/public/marketing/client-board-dark.webp';
import clientBoard from '@/public/marketing/client-board.webp';
import milestonesDark from '@/public/marketing/milestones-dark.webp';
import milestones from '@/public/marketing/milestones.webp';
import overviewDark from '@/public/marketing/overview-dark.webp';
import overview from '@/public/marketing/overview.webp';
import timelineDark from '@/public/marketing/workspace-timeline-dark.webp';
import timeline from '@/public/marketing/workspace-timeline.webp';
import { cn } from '@/lib/utils';
import Image from 'next/image';

const SHOTS = {
  milestones: [milestones, milestonesDark],
  clientBoard: [clientBoard, clientBoardDark],
  approval: [approval, approvalDark],
  overview: [overview, overviewDark],
  timeline: [timeline, timelineDark],
} as const;

export type ProductShotName = keyof typeof SHOTS;

/**
 * A screenshot of the app in the page's own theme. Both are lazy, so the
 * browser only downloads the one it shows.
 */
export function ProductShot({
  shot,
  alt,
  sizes,
  className,
}: Readonly<{ shot: ProductShotName; alt: string; sizes: string; className?: string }>) {
  const [light, dark] = SHOTS[shot];
  const shared = cn('h-auto w-full rounded-xl border bg-card', className);
  return (
    <>
      <Image src={light} alt={alt} sizes={sizes} className={cn(shared, 'dark:hidden')} />
      <Image src={dark} alt={alt} sizes={sizes} className={cn(shared, 'hidden dark:block')} />
    </>
  );
}
