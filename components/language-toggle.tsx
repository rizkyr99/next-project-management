'use client';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { LOCALE_LABELS, type Locale } from '@/lib/i18n/locale';
import { Check, Globe } from 'lucide-react';
import { useLocale } from './locale-provider';

const OPTIONS: Locale[] = ['en', 'id'];

export function LanguageToggle() {
  const { locale, setLocale } = useLocale();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant='ghost'
          size='sm'
          className='h-8 gap-1.5 px-2 text-xs font-medium text-muted-foreground hover:text-foreground'
          aria-label={`Language: ${LOCALE_LABELS[locale].name}`}>
          <Globe className='size-3.5' aria-hidden />
          <span>{LOCALE_LABELS[locale].short}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='w-44'>
        {OPTIONS.map((code) => (
          <DropdownMenuItem key={code} onClick={() => setLocale(code)} className='justify-between'>
            <span>{LOCALE_LABELS[code].name}</span>
            {locale === code && <Check className='size-3.5 text-primary' aria-hidden />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
