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
}

// A category's icon as a thin line in a deep shade of its own colour (see categoryTone), with no tile behind it, so
// categories read apart in a list without boxes. An emoji keeps the phone's own colours. A colour that is not a hex
// value is drawn in the ink.
export function CategoryIcon({ name, color, size = 16, square = 34 }: Props) {
  const tone = categoryTone(color);
  return (
    <View
      style={[
        styles.chip,
        {
          width: square,
          height: square,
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
