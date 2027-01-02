import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { SECTION_GAP, SECTION_TITLE } from '@/constants/textStyles';
import { SCREEN } from '@/components/screenStyles';
import { DAY_GAP } from '@/features/plan/ComingUpSection';
import { themedStyles } from '@/theme/themedStyles';

/** A heading above a card on Scheduled. */
export function SectionHead({ title }: { title: string }) {
  return (
    <View style={styles.head}>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    head: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      alignItems: 'baseline',
      justifyContent: 'space-between',
      marginHorizontal: SCREEN.gutter,
      // The same gap as the dates above it, so Later reads as part of one list.
      marginTop: DAY_GAP,
      marginBottom: SECTION_GAP.bottom,
    },
    title: SECTION_TITLE,
  })
);
