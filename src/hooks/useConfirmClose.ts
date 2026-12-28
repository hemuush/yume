import { useStableCallback } from './useStableCallback';
import { showAlert } from '@/components/AppDialog';

/**
 * How a long form in a sheet closes: at once while nothing was entered, else after asking, as Add does. Back, the ✕, a tap
 * outside and a swipe down all come through the sheet's `onClose`, so none of them drops what was typed without a word.
 *
 * A link out of the sheet passes where it leads as `then`: it is followed only if the sheet does close.
 */
export function useConfirmClose(hasEntered: () => boolean, close: () => void): (then?: () => void) => void {
  return useStableCallback((then?: unknown) => {
    const leave = () => {
      close();
      // A press handler hands over its event here: only a destination is followed.
      if (typeof then === 'function') then();
    };
    if (!hasEntered()) {
      leave();
      return;
    }
    showAlert('Discard what you’ve entered?', 'It hasn’t been saved.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: leave },
    ]);
  });
}
