import { StyleSheet, View } from 'react-native';
import { SCREEN } from '@/components/screenStyles';
import { Skeleton } from '@/components/Skeleton';
import { themedStyles } from '@/theme/themedStyles';

/** A page's main figure while it loads: its label, the figure and the line under it as still blocks, centred. */
export function FigureSkeleton() {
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
  })
);
