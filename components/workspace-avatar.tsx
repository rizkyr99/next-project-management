import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

/** A workspace's image, or its first letter. Decorative: the name is always next to it. */
export function WorkspaceAvatar({
  name,
  image,
  className,
}: Readonly<{ name: string; image: string | null; className?: string }>) {
  return (
    <Avatar aria-hidden className={cn('rounded-lg', image && 'border', className)}>
      {image && <AvatarImage src={image} alt='' className='object-cover' />}
      <AvatarFallback className='rounded-none bg-sidebar-primary font-bold text-sidebar-primary-foreground'>
        {name.charAt(0).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}
