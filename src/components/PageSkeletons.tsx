import { View, StyleSheet } from 'react-native';
import { Skeleton } from './Skeleton';
import { FigureSkeleton } from './FigureSkeleton';
import { CardRowsSkeleton } from './ListSkeleton';
import { SCREEN } from './screenStyles';
import { themedStyles } from '@/theme/themedStyles';

// Loading placeholders in the shape of each page's own layout, so nothing moves about when the data lands.

/** Equal columns of a small label over its value, under a page's figure. */
function FactsSkeleton({ count }: { count: number }) {
  return (
    <View style={styles.facts}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={styles.fact}>
          <Skeleton width={60} height={9} radius={4} />
          <Skeleton width={76} height={14} radius={5} />
        </View>
      ))}
    </View>
  );
}

/** Friends & family: the main figure over its two sides, then the open list. */
export function PeopleSkeleton() {
  return (
    <View>
      <FigureSkeleton />
      <FactsSkeleton count={2} />
      <View style={styles.list}>
        <CardRowsSkeleton rows={3} subtitle />
      </View>
    </View>
  );
}

/** Backup: when it last ran, its two facts and button, then the restore points. */
export function BackupSkeleton() {
  return (
    <View>
      <FigureSkeleton />
      <FactsSkeleton count={2} />
      <View style={styles.button}>
        <Skeleton width={260} height={48} radius={24} style={styles.wide} />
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

/** Alerts: the figure to pay soon over its three counts. */
export function AlertsHeroSkeleton() {
  return (
    <View>
      <FigureSkeleton />
      <View style={styles.chips}>
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} width={72} height={32} radius={16} />
        ))}
      </View>
    </View>
  );
}

/** A category's page: its month's figure, then the small facts. */
export function CategoryHeroSkeleton() {
  return (
    <View>
      <FigureSkeleton />
      <FactsSkeleton count={3} />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    facts: { flexDirection: 'row', marginHorizontal: SCREEN.gutter },
    fact: { flex: 1, alignItems: 'center', gap: 8 },
    chips: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
    button: { marginHorizontal: SCREEN.gutter, marginTop: 20 },
    wide: { width: '100%' },
    list: { marginTop: 16 },
  })
);
