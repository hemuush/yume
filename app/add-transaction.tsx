import { useHoldScheme } from '@/theme/useHoldScheme';
import { AddEntryView } from '@/features/add/components/AddEntryView';
import { useAddEntryModel } from '@/features/add/hooks/useAddEntryModel';
import type { ReactElement } from 'react';
export default function AddTransactionScreen(): ReactElement {
  useHoldScheme();
  const model = useAddEntryModel();
  return <AddEntryView model={model} />;
}
