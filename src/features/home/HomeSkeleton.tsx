import { View } from 'react-native';
import { Skeleton } from '@/components/Skeleton';
import { SCREEN } from '@/components/screenStyles';
import { useContentWidth } from '@/components/ColumnFrame';
import { HeroActionsSkeleton } from './HeroActions';

export { CardRowsSkeleton } from '@/components/ListSkeleton';

/**
 * Matches the month card while it loads: label, figure, today's line, the month line and the shortcuts.
 */
export function ThisMonthHeroSkeleton() {
  const width = Math.max(0, useContentWidth() - 12);
  return (
    <>
      <View style={styles.figure}>
        <Skeleton width={96} height={13} radius={4} />
        <Skeleton width={Math.min(190, width)} height={46} radius={10} />
        <Skeleton width={Math.min(230, width)} height={15} radius={4} />
        <Skeleton width={width} height={4} radius={2} />
        <Skeleton width={Math.min(170, width)} height={14} radius={4} />
      </View>
      <View style={styles.line}>
        <Skeleton width={width + 12} height={118} radius={14} />
      </View>
      <HeroActionsSkeleton />
    </>
  );
}

/** The accounts line while the page loads. */
export function AccountLineSkeleton() {
  return (
    <View style={styles.account}>
      <Skeleton width={useContentWidth()} height={48} radius={16} />
    </View>
  );
}

const styles = {
  figure: { paddingHorizontal: SCREEN.gutter + 6, paddingTop: 4, gap: 8 },
  line: { paddingHorizontal: SCREEN.gutter, marginTop: 12 },
  account: { marginHorizontal: SCREEN.gutter, marginTop: 10 },
} as const;
