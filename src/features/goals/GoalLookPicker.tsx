import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { InsightDisclosure } from '@/components/InsightCard';
import { CATEGORY_COLOR_PALETTE, theme } from '@/constants/theme';
import { categoryTone } from '@/lib/categoryTone';
import { GOAL_ICON_CHOICES } from '@/lib/goalLook';
import { withPressed } from '@/lib/pressed';
import { themedStyles } from '@/theme/themedStyles';

const GAP = 8;
const MIN_CELL = 44;

/** The goal's icon and colour, folded away: a goal already has both, so they are only opened to change them. */
export function GoalLookPicker({
  icon,
  color,
  onIcon,
  onColor,
}: {
  icon: string;
  color: string;
  onIcon: (icon: string) => void;
  onColor: (color: string) => void;
}) {
  const [width, setWidth] = useState(0);
  const columns = Math.max(1, Math.floor((width + GAP) / (MIN_CELL + GAP)));
  const cell = width > 0 ? Math.floor((width - GAP * (columns - 1)) / columns) : MIN_CELL;
  const tone = categoryTone(color);
  return (
    <InsightDisclosure title="Icon and colour">
      <View onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}>
        <View style={styles.colors} accessibilityRole="radiogroup" accessibilityLabel="Colour">
          {CATEGORY_COLOR_PALETTE.map((c, i) => (
            <Pressable
              key={c}
              onPress={() => onColor(c)}
              accessibilityRole="radio"
              accessibilityLabel={`Colour ${i + 1}`}
              accessibilityState={{ checked: color === c }}
              style={withPressed([styles.swatch, color === c && styles.picked])}
            >
              <View style={[styles.swatchFill, { backgroundColor: c }]}>
                {color === c && <Feather name="check" size={16} color={theme.colors.ink} />}
              </View>
            </Pressable>
          ))}
        </View>
        <View style={styles.icons} accessibilityRole="radiogroup" accessibilityLabel="Icon">
          {(GOAL_ICON_CHOICES.includes(icon) ? GOAL_ICON_CHOICES : [icon, ...GOAL_ICON_CHOICES]).map(
            (name) => (
              <Pressable
                key={name}
                onPress={() => onIcon(name)}
                accessibilityRole="radio"
                accessibilityLabel={name.replace(/-/g, ' ')}
                accessibilityState={{ checked: icon === name }}
                style={withPressed([
                  styles.icon,
                  { width: cell },
                  icon === name && [
                    styles.picked,
                    { backgroundColor: tone?.fill ?? theme.colors.surfaceAlt },
                  ],
                ])}
              >
                <CategoryGlyph
                  name={name}
                  size={21}
                  color={icon === name ? (tone?.glyph ?? theme.colors.ink) : theme.colors.ink}
                />
              </Pressable>
            )
          )}
        </View>
      </View>
    </InsightDisclosure>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    colors: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 },
    swatch: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 999,
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    swatchFill: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    picked: { borderColor: theme.colors.ink },
    icons: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
    icon: {
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 14,
      borderWidth: 1,
      borderColor: theme.colors.borderSoft,
      backgroundColor: theme.colors.surface,
    },
  })
);
