import { StyleSheet, View } from 'react-native';
import { SCREEN } from '@/components/screenStyles';
import { Text } from '@/components/Text';
import { theme } from '@/constants/theme';
import { themedStyles } from '@/theme/themedStyles';

/** A quiet heading over a card on this page, with an optional figure beside it and one control on the right. */
export function PartTitle({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children?: React.ReactNode;
}) {
  return (
    <View style={styles.head}>
      <Text style={styles.title}>
        <Text accessibilityRole="header">{title}</Text>
        {!!note && <Text style={styles.note}>{`  ${note}`}</Text>}
      </Text>
      {children}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    head: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      columnGap: 8,
      minHeight: 22,
      marginTop: 14,
      marginBottom: 6,
      marginHorizontal: SCREEN.gutter + 2,
    },
    title: {
      flexShrink: 1,
      fontFamily: theme.font.bodyBold,
      fontSize: 13,
      lineHeight: 18,
      color: theme.colors.textSecondary,
    },
    note: { fontFamily: theme.font.body, fontSize: 12, fontVariant: ['tabular-nums'] },
  })
);
