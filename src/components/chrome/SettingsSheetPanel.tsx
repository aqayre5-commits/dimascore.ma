'use client';

import type { RefObject } from 'react';
import { useTranslations } from 'next-intl';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ThemeToggle } from './ThemeToggle';
import { LangSwitcher } from './LangSwitcher';

export function SettingsSheetPanel({
  open,
  onOpenChange,
  triggerRef,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
}) {
  const t = useTranslations('mobileTabBar');
  const tNav = useTranslations('nav');

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="max-h-dvh overflow-y-auto pb-[env(safe-area-inset-bottom)]"
        finalFocus={triggerRef}
      >
        <SheetHeader>
          <SheetTitle className="text-text-primary">{t('settings')}</SheetTitle>
        </SheetHeader>

        <div className="px-4 pb-4">
          <div className="flex items-center justify-between border-b border-border-subtle py-3">
            <span className="text-sm font-medium text-text-primary">{t('theme')}</span>
            <ThemeToggle />
          </div>
          <div className="flex items-start justify-between gap-3 py-3">
            <span className="flex min-h-7 items-center text-sm font-medium text-text-primary">
              {tNav('language')}
            </span>
            <LangSwitcher inline />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
