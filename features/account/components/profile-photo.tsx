'use client';

import { ImagePicker } from '@/components/image-picker';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { authClient } from '@/lib/auth-client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { removeAvatar, uploadAvatar } from '../avatar-actions';

/** I11: your photo on the account page: upload a new one or go back to initials. */
export function ProfilePhoto({
  image,
  name,
  email,
  initials,
}: Readonly<{ image: string | null; name: string; email: string; initials: string }>) {
  const router = useRouter();
  // The header reads the photo from the client session; refresh it too.
  const { refetch: refetchSession } = authClient.useSession();
  const [shown, setShown] = useState(image);

  return (
    <div className='flex flex-wrap items-center gap-4'>
      <Avatar className='size-16'>
        {shown && <AvatarImage src={shown} alt='' referrerPolicy='no-referrer' />}
        <AvatarFallback className='text-lg'>{initials}</AvatarFallback>
      </Avatar>
      <div className='min-w-0 flex-1'>
        <p className='font-medium'>{name}</p>
        <p className='truncate text-sm text-muted-foreground'>{email}</p>
      </div>
      <ImagePicker
        hasImage={shown !== null}
        noun='photo'
        inputLabel='Profile photo file'
        fit='cover'
        upload={uploadAvatar}
        remove={removeAvatar}
        onChange={(next) => {
          setShown(next);
          router.refresh();
          void refetchSession();
        }}
      />
    </div>
  );
}
