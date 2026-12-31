'use client';

import { Button } from '@/components/ui/button';
import type { ActionResult } from '@/lib/authz';
import { squareImage } from '@/lib/square-image';
import { Camera, Trash2 } from 'lucide-react';
import { useRef, useTransition } from 'react';
import { toast } from 'sonner';

interface ImagePickerProps {
  /** Whether there's an image now. */
  hasImage: boolean;
  noun: 'photo' | 'image';
  inputLabel: string;
  fit: 'cover' | 'contain';
  upload: (form: FormData) => Promise<ActionResult<{ image: string }>>;
  remove: () => Promise<ActionResult>;
  onChange: (image: string | null) => void;
}

/** Upload, change and remove buttons for a small square image. */
export function ImagePicker({ hasImage, noun, inputLabel, fit, upload, remove, onChange }: Readonly<ImagePickerProps>) {
  const input = useRef<HTMLInputElement>(null);
  const [isPending, startTransition] = useTransition();
  const title = noun === 'photo' ? 'Photo' : 'Image';
  const fail = (message: string) => toast.error(message, { position: 'top-center' });

  const choose = (file: File | undefined) => {
    if (!file) return;
    startTransition(async () => {
      let square: Blob;
      try {
        square = await squareImage(file, fit);
      } catch {
        fail('That file couldn’t be read as an image. Try a PNG, JPEG or WebP.');
        return;
      }
      const form = new FormData();
      form.set('photo', square, square.type === 'image/webp' ? 'photo.webp' : 'photo.jpg');
      const result = await upload(form);
      if (result.error !== undefined) {
        fail(result.error);
        return;
      }
      onChange(result.image);
      toast.success(`${title} updated`, { position: 'top-center' });
    });
  };

  const clear = () =>
    startTransition(async () => {
      const result = await remove();
      if (result.error !== undefined) {
        fail(result.error);
        return;
      }
      onChange(null);
      toast.success(`${title} removed`, { position: 'top-center' });
    });

  return (
    <div className='flex gap-2'>
      <input
        ref={input}
        type='file'
        accept='image/png,image/jpeg,image/gif,image/webp'
        className='sr-only'
        tabIndex={-1}
        aria-label={inputLabel}
        onChange={(e) => {
          choose(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <Button type='button' variant='outline' size='sm' disabled={isPending} onClick={() => input.current?.click()}>
        <Camera />
        {hasImage ? `Change ${noun}` : `Upload ${noun}`}
      </Button>
      {hasImage && (
        <Button type='button' variant='ghost' size='sm' disabled={isPending} onClick={clear}>
          <Trash2 />
          Remove
        </Button>
      )}
    </div>
  );
}
