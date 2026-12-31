import { View, StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { categoryTone } from '@/lib/categoryTone';
import { themedStyles } from '@/theme/themedStyles';

interface Props {
  name: string;
  color?: string;
  size?: number;
  square?: number;
  /** A circle instead of a rounded square — Home's rows (the Home A sign-off). */
  round?: boolean;
  ledgerStyle?: boolean;
}

// A category's icon as a thin line in a deep shade of its own colour (see categoryTone), with no tile behind it, so
// categories read apart in a list without boxes. An emoji keeps the phone's own colours. A colour that is not a hex
// value is drawn in the ink.
export function CategoryIcon({ name, color, size = 16, square = 34, round = false }: Props) {
  const tone = categoryTone(color);
  return (
    <View
      style={[
        styles.chip,
        {
          width: square,
          height: square,
          borderRadius: round ? square / 2 : square * 0.32,
        },
      ]}
    >
      <CategoryGlyph name={name} size={size} color={tone ? tone.glyph : theme.colors.ink} />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    chip: {
      alignItems: 'center',
      justifyContent: 'center',
    },
  })
);
