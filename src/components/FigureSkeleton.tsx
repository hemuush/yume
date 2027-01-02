import { StyleSheet, View } from 'react-native';
import { SCREEN } from '@/components/screenStyles';
import { Skeleton } from '@/components/Skeleton';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/**
 * A page's main figure while it loads: its label, the figure and the line under it as still blocks, centred. `split`
 * is the two-column top (SplitFigure): the figure on the left, two fact tiles on the right.
 */
export function FigureSkeleton({ split = false }: { split?: boolean }) {
  if (split) {
    return (
      <View style={styles.split}>
        <View style={styles.main}>
          <Skeleton width={110} height={10} radius={5} />
          <Skeleton width={160} height={34} radius={10} />
          <Skeleton width={130} height={10} radius={5} />
        </View>
        <View style={styles.side}>
          {[0, 1].map((i) => (
            <View key={i} style={styles.fact}>
              <Skeleton width={60} height={9} radius={4} />
              <Skeleton width={76} height={14} radius={5} />
            </View>
          ))}
        </View>
      </View>
    );
  }
  return (
    <View style={styles.wrap}>
      <Skeleton width={110} height={10} radius={5} />
      <Skeleton width={190} height={36} radius={10} style={styles.figure} />
      <Skeleton width={150} height={10} radius={5} />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { marginHorizontal: SCREEN.gutter, paddingTop: 23, paddingBottom: 30, alignItems: 'center' },
    figure: { marginVertical: 14 },
    split: {
      marginHorizontal: SCREEN.gutter,
      paddingTop: 16,
      paddingBottom: 24,
      flexDirection: 'row',
      alignItems: 'center',
      columnGap: 8,
    },
    side: { width: 120, rowGap: 8 },
    fact: {
      minHeight: 48,
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: 12,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.colors.surface,
    },
    main: { flex: 1, gap: 12 },
  })
);
