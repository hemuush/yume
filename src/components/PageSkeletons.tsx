import { View, StyleSheet } from 'react-native';
import { Skeleton } from './Skeleton';
import { CardRowsSkeleton } from './ListSkeleton';
import { SCREEN } from './screenStyles';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

// Loading placeholders in the shape of each page's own layout, so nothing moves about when the data lands.

/** Friends & family: the plain-words total over its two sides, then the open list. */
export function PeopleSkeleton() {
  return (
    <View>
      <View style={[styles.card, styles.noTopGap]}>
        <View style={styles.pad}>
          <Skeleton width={140} height={13} radius={4} />
          <Skeleton width={150} height={30} radius={6} />
        </View>
        <View style={styles.sides}>
          {[0, 1].map((i) => (
            <View key={i} style={styles.side}>
              <Skeleton width={80} height={11} radius={4} />
              <Skeleton width={90} height={18} radius={5} />
              <Skeleton width={70} height={11} radius={4} />
            </View>
          ))}
        </View>
      </View>
      <View style={styles.list}>
        <CardRowsSkeleton rows={3} subtitle />
      </View>
    </View>
  );
}

/** Loans' top card: the repaid ring beside the figures. */
export function LoansHeroSkeleton() {
  return (
    <View style={styles.ringRow}>
      <Skeleton width={100} height={100} circle />
      <View style={styles.copy}>
        <Skeleton width={70} height={12} radius={4} />
        <Skeleton width={140} height={30} radius={6} />
        <Skeleton width={110} height={11} radius={4} />
        <Skeleton width={160} height={28} radius={6} />
      </View>
    </View>
  );
}

/** Backup's status card (shield, title, line, button), then the schedule card. */
export function BackupSkeleton() {
  return (
    <View>
      <View style={[styles.card, styles.centred]}>
        <Skeleton width={64} height={64} circle />
        <Skeleton width={160} height={20} radius={5} />
        <Skeleton width={220} height={13} radius={4} />
        <Skeleton width={240} height={48} radius={999} />
      </View>
      <View style={[styles.card, styles.pad, styles.list]}>
        <Skeleton width={240} height={44} radius={12} />
        <Skeleton width={220} height={12} radius={4} />
      </View>
    </View>
  );
}

/** Categories: cards two across. */
export function CategoriesSkeleton() {
  return (
    <View style={styles.grid}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <View key={i} style={styles.tile}>
          <Skeleton width={36} height={36} radius={12} />
          <Skeleton width={90} height={13} radius={4} />
          <Skeleton width={60} height={11} radius={4} />
        </View>
      ))}
    </View>
  );
}

/** Investments' top card: what it is worth, the gain line, then the trend. */
export function InvestmentsHeroSkeleton() {
  return (
    <View style={styles.card}>
      <View style={styles.pad}>
        <Skeleton width={90} height={13} radius={4} />
        <Skeleton width={160} height={30} radius={6} />
        <Skeleton width={220} height={13} radius={4} />
      </View>
      <View style={styles.pad}>
        <Skeleton width={260} height={72} radius={8} />
        <Skeleton width={200} height={32} radius={999} />
      </View>
    </View>
  );
}

/** Alerts' top card: the figure, the urgency chips and the item to do first. */
export function AlertsHeroSkeleton() {
  return (
    <View style={[styles.card, styles.pad]}>
      <Skeleton width={90} height={12} radius={4} />
      <Skeleton width={130} height={30} radius={6} />
      <View style={styles.chips}>
        <Skeleton width={60} height={24} radius={999} />
        <Skeleton width={60} height={24} radius={999} />
      </View>
      <Skeleton width={260} height={64} radius={theme.radius.xl} />
    </View>
  );
}

/** A category's page: its mark and figure, then the small facts. */
export function CategoryHeroSkeleton() {
  return (
    <View style={[styles.card, styles.pad]}>
      <View style={styles.lead}>
        <Skeleton width={48} height={48} circle />
        <View style={styles.leadCopy}>
          <Skeleton width={110} height={13} radius={4} />
          <Skeleton width={130} height={30} radius={6} />
        </View>
      </View>
      <Skeleton width={260} height={34} radius={6} />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    card: {
      marginHorizontal: SCREEN.gutter,
      marginTop: theme.layout.screenTopGap,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.home.edge,
      backgroundColor: theme.colors.home.surface,
      overflow: 'hidden',
    },
    // Friends & family's page already leaves the gap above its first card.
    noTopGap: { marginTop: 0 },
    pad: { padding: 14, gap: 8 },
    centred: { padding: 14, gap: 10, alignItems: 'center' },
    sides: { flexDirection: 'row' },
    side: { flex: 1, paddingHorizontal: 16, paddingVertical: 10, gap: 6 },
    list: { marginTop: 12 },
    ringRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    copy: { flex: 1, gap: 6 },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginHorizontal: SCREEN.gutter,
    },
    tile: {
      flexGrow: 1,
      flexBasis: '45%',
      padding: 12,
      gap: 8,
      borderRadius: theme.radius.xl,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.borderSoft,
      backgroundColor: theme.colors.surface,
    },
    chips: { flexDirection: 'row', gap: 6 },
    lead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    leadCopy: { gap: 6 },
  })
);
