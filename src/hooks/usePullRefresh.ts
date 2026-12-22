import { useState } from 'react';
import type { RefreshControlProps } from 'react-native';
import { pullRefreshColors } from '@/components/pullRefreshColors';
import { useSaveOnce } from '@/hooks/useSaveOnce';

/**
 * The props of a screen's `RefreshControl`: pull the page down to read its figures again. `headerHeight` is the
 * header drawn over the page, which the spinner has to clear. A second pull while one is running does nothing.
 */
export function usePullRefresh(reload: () => Promise<unknown>, headerHeight: number): RefreshControlProps {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useSaveOnce(async () => {
    setRefreshing(true);
    try {
      await reload();
    } finally {
      setRefreshing(false);
    }
  });
  return {
    refreshing,
    onRefresh: () => void onRefresh(),
    ...pullRefreshColors(),
    // Android draws the spinner at the list's top edge, which is under the header.
    progressViewOffset: headerHeight,
  };
}
