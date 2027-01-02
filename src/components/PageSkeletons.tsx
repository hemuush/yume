import { View, StyleSheet } from 'react-native';
import { Skeleton } from './Skeleton';
import { FigureSkeleton } from './FigureSkeleton';
import { CardRowsSkeleton } from './ListSkeleton';
import { SCREEN } from './screenStyles';
import { themedStyles } from '@/theme/themedStyles';

// Loading placeholders in the shape of each page's own layout, so nothing moves about when the data lands.

/** Friends & family: the two sides beside the net figure, then the open list. */
export function PeopleSkeleton() {
  return (
    <View>
      <FigureSkeleton split />
      <View style={styles.list}>
        <CardRowsSkeleton rows={3} subtitle />
      </View>
    </View>
  );
}

/** Backup: the card with when it last ran and its button, then the restore points. */
export function BackupSkeleton() {
  return (
    <View>
      <View style={styles.statusRows}>
        <CardRowsSkeleton rows={3} subtitle />
      </View>
      <View style={styles.list}>
        <CardRowsSkeleton rows={3} subtitle />
      </View>
    </View>
  );
}

/** Categories: the list. */
export function CategoriesSkeleton() {
  return <CardRowsSkeleton rows={6} subtitle />;
}

/** Alerts: the figure to pay soon, on the left. */
export function AlertsHeroSkeleton() {
  return (
    <View style={styles.total}>
      <Skeleton width={110} height={10} radius={5} />
      <Skeleton width={150} height={30} radius={8} />
    </View>
  );
}

/** A category's page: its count and average beside the month's figure. */
export function CategoryHeroSkeleton() {
  return <FigureSkeleton split />;
}

const styles = themedStyles(() =>
  StyleSheet.create({
    statusRows: { marginTop: 8 },
    total: { marginHorizontal: SCREEN.gutter, paddingTop: 12, paddingBottom: 8, gap: 10 },
    list: { marginTop: 16 },
  })
);
