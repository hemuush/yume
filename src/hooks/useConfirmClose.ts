import { useStableCallback } from './useStableCallback';
import { showAlert } from '@/components/AppDialog';

/**
 * How a long form in a sheet closes: at once while nothing was entered, else after asking, as Add does. Back, the ✕, a tap
 * outside and a swipe down all come through the sheet's `onClose`, so none of them drops what was typed without a word.
 */
export function useConfirmClose(hasEntered: () => boolean, close: () => void): () => void {
  return useStableCallback(() => {
    if (!hasEntered()) {
      close();
      return;
    }
    showAlert('Discard what you’ve entered?', 'It hasn’t been saved.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: close },
    ]);
  });
}
