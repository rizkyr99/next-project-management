'use client';

import { ImagePicker } from '@/components/image-picker';
import { WorkspaceAvatar } from '@/components/workspace-avatar';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { removeWorkspaceImage, uploadWorkspaceImage } from '../image-actions';

/** The workspace's image in Settings → General. Owners and admins can change it. */
export function WorkspaceImage({
  workspaceId,
  name,
  image,
  canEdit,
}: Readonly<{ workspaceId: string; name: string; image: string | null; canEdit: boolean }>) {
  const router = useRouter();
  const [shown, setShown] = useState(image);

  return (
    <div className='flex flex-wrap items-center gap-4'>
      <WorkspaceAvatar name={name} image={shown} className='size-16 text-xl' />
      <div className='min-w-40 flex-1'>
        <p className='text-sm font-medium'>Workspace image</p>
        <p className='text-sm text-muted-foreground'>
          Your logo, shown in the sidebar, on invites and on links you share with clients.
        </p>
      </div>
      {canEdit && (
        <ImagePicker
          hasImage={shown !== null}
          noun='image'
          inputLabel='Workspace image file'
          fit='contain'
          upload={(form) => uploadWorkspaceImage(workspaceId, form)}
          remove={() => removeWorkspaceImage(workspaceId)}
          onChange={(next) => {
            setShown(next);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
