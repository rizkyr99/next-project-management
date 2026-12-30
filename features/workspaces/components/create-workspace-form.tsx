'use client';

import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { workspaceUrlFromName } from '@/lib/workspace-url';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import z from 'zod';
import { createWorkspace } from '../actions';
import { toast } from 'sonner';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import { useRouter } from 'next/navigation';
import { workspaceFormSchema } from '../schema';

interface CreateWorkspaceFormProps {
  onSuccess?: () => void;
  /** In a dialog: closes it. Without this, the button goes back a page. */
  onCancel?: () => void;
}

export function CreateWorkspaceForm({ onSuccess, onCancel }: CreateWorkspaceFormProps) {
  const router = useRouter();
  // The URL follows the name until someone types their own; clearing it goes back to following.
  const [urlFromName, setUrlFromName] = useState(true);
  // Stays set while the new workspace opens: a second submit would create another one.
  const [created, setCreated] = useState(false);
  const form = useForm<z.infer<typeof workspaceFormSchema>>({
    resolver: zodResolver(workspaceFormSchema),
    defaultValues: {
      name: '',
      url: '',
      description: '',
    },
  });

  const onSubmit = async (values: z.infer<typeof workspaceFormSchema>) => {
    const result = await createWorkspace({ ...values, urlFromName });
    if ('error' in result && result.error !== undefined) {
      if ('field' in result && result.field) {
        form.setError(result.field, { message: result.error }, { shouldFocus: true });
        return;
      }
      toast.error(result.error, { position: 'top-center' });
      return;
    }
    setCreated(true);
    router.push(`/workspaces/${result.slug}`);
    onSuccess?.();
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className='space-y-4'>
        <FormField
          control={form.control}
          name='name'
          render={({ field }) => (
            <FormItem>
              <FormLabel>Workspace Name</FormLabel>
              <FormControl>
                <Input
                  placeholder='e.g. Tide Corp Design'
                  {...field}
                  onChange={(e) => {
                    field.onChange(e);
                    if (urlFromName) {
                      form.setValue('url', workspaceUrlFromName(e.target.value), {
                        shouldValidate: form.formState.isSubmitted,
                      });
                    }
                  }}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name='url'
          render={({ field }) => (
            <FormItem>
              <FormLabel>Workspace URL</FormLabel>
              <FormControl>
                <Input
                  placeholder='e.g. tide-corp-design'
                  autoCapitalize='none'
                  spellCheck={false}
                  {...field}
                  onChange={(e) => {
                    field.onChange(e);
                    setUrlFromName(e.target.value === '');
                  }}
                />
              </FormControl>
              <FormDescription>
                Filled in from the name. You can edit it now, but not after the workspace is created.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name='description'
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                Description{' '}
                <span className='ml-auto text-xs font-normal text-muted-foreground'>
                  Optional
                </span>
              </FormLabel>
              <FormControl>
                <Textarea placeholder='Describe your workspace' {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Separator className='mt-8' />
        <div className='flex justify-between'>
          <Button type='button' variant='ghost' onClick={onCancel ?? (() => router.back())}>
            {onCancel ? 'Cancel' : 'Back'}
          </Button>
          <Button type='submit' disabled={form.formState.isSubmitting || created}>Create Workspace</Button>
        </div>
      </form>
    </Form>
  );
}
