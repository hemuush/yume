import { StyleSheet, View } from 'react-native';
import { SCREEN } from '@/components/screenStyles';
import { Skeleton } from '@/components/Skeleton';
import { themedStyles } from '@/theme/themedStyles';

/** `FigureBlock` while its figures load: the label, the figure and its line as still blocks, centred the same way. */
export function FigureSkeleton() {
  return (
    <View style={styles.wrap}>
      <Skeleton width={110} height={10} radius={3} />
      <Skeleton width={190} height={36} radius={6} style={styles.figure} />
      <Skeleton width={150} height={11} radius={3} />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    wrap: { marginHorizontal: SCREEN.gutter, paddingTop: 23, paddingBottom: 30, alignItems: 'center' },
    figure: { marginVertical: 14 },
  })
);
