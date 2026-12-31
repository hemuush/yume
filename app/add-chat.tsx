import { useHoldScheme } from '@/theme/useHoldScheme';
import type { ReactElement } from 'react';
import { AddChatScreen } from '@/features/add/chat/AddChatScreen';

export default function AddChatRoute(): ReactElement {
  useHoldScheme();
  return <AddChatScreen />;
}
