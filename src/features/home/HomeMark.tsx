import { StyleSheet } from 'react-native';
import { themedStyles } from '@/theme/themedStyles';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { badgeInk, IconBadge, type BadgeTone } from '@/components/IconBadge';
import { ROW_GLYPH, ROW_ICON } from '@/components/rowMetrics';

/** The badge at the start of a row, sky or in the tone of what the row says: a rounded square, or `round` on Home. */
export function HomeMark({
  name,
  tone = 'plain',
  round = false,
}: {
  name: string;
  tone?: BadgeTone;
  round?: boolean;
}) {
  return (
    <IconBadge tone={tone} style={!round && styles.square}>
      <CategoryGlyph name={name} size={ROW_GLYPH} color={badgeInk(tone)} />
    </IconBadge>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({ square: { borderRadius: Math.round(ROW_ICON * 0.32) } })
);
