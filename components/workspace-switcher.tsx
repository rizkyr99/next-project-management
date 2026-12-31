'use client';
import { useMemo, useState } from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from './ui/sidebar';
import { WorkspaceAvatar } from './workspace-avatar';
import { ChevronsUpDown } from 'lucide-react';
import { CreateWorkspaceDialog } from '@/features/workspaces/components/create-workspace-dialog';
import { useParams, useRouter } from 'next/navigation';

interface Workspace {
  id: string;
  name: string;
  slug: string;
  image: string | null;
}

interface WorkspaceSwitcherProps {
  workspaces?: Workspace[];
}

export function WorkspaceSwitcher({ workspaces = [] }: WorkspaceSwitcherProps) {
  const [open, setOpen] = useState(false);
  const [optimisticSlug, setOptimisticSlug] = useState<string | null>(null);
  const { isMobile, setOpenMobile } = useSidebar();

  const router = useRouter();
  const params = useParams<{ workspaceSlug: string }>();
  const slug = params.workspaceSlug;

  const activeWorkspace = useMemo(() => {
    if (!workspaces.length) return null;
    const currentSlug = optimisticSlug ?? slug;
    return workspaces.find((w) => w.slug === currentSlug) ?? workspaces[0] ?? null;
  }, [slug, optimisticSlug, workspaces]);

  const handleSelectWorkspace = (workspace: Workspace) => {
    setOptimisticSlug(workspace.slug);
    router.push(`/workspaces/${workspace.slug}`);
    setOpen(false);
    if (isMobile) setOpenMobile(false);
  };

  if (!activeWorkspace) return null;

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu open={open} onOpenChange={setOpen}>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size='lg'
              className='data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground'>
              <WorkspaceAvatar name={activeWorkspace.name} image={activeWorkspace.image} />
              <div className='flex-1 text-sm leading-tight'>
                <span className='truncate font-medium'>
                  {activeWorkspace.name}
                </span>
              </div>
              <ChevronsUpDown className='ml-auto' />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className='w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg'
            align='start'
            side={isMobile ? 'bottom' : 'right'}
            sideOffset={4}>
            <DropdownMenuLabel className='text-muted-foreground text-xs'>
              Workspaces
            </DropdownMenuLabel>
            {workspaces.map((workspace) => (
              <DropdownMenuItem
                key={workspace.id}
                onClick={() => handleSelectWorkspace(workspace)}
                className='p-2'>
                <WorkspaceAvatar name={workspace.name} image={workspace.image} className='size-6 rounded-md text-xs' />
                {workspace.name}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <CreateWorkspaceDialog onSuccess={() => setOpen(false)} />
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
