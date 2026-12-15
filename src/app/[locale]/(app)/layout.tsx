import '../../globals.css';

import { LocaleAppLayout } from '@/components/providers/LocaleAppLayout';
import type { ComponentProps } from 'react';

export default function AppLayout(
  props: Omit<ComponentProps<typeof LocaleAppLayout>, 'directory'>,
) {
  return <LocaleAppLayout {...props} />;
}
