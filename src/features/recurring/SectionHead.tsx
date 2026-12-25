import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { SECTION_GAP, SECTION_TITLE } from '@/constants/textStyles';
import { SCREEN } from '@/components/screenStyles';
import { themedStyles } from '@/theme/themedStyles';

/** A heading above a card on Recurring. */
export function SectionHead({ title }: { title: string }) {
  return (
    <View style={styles.head}>
      <Text style={styles.title}>{title}</Text>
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
      marginTop: SECTION_GAP.top,
      marginBottom: SECTION_GAP.bottom,
    },
    title: SECTION_TITLE,
  })
);
