import { CategoryGlyph } from '@/components/CategoryGlyph';
import { badgeInk, IconBadge } from '@/components/IconBadge';
import { ROW_GLYPH, ROW_ICON } from '@/components/rowMetrics';
import { categoryTone } from '@/lib/categoryTone';

interface Props {
  name: string;
  color?: string;
  /** The badge's width; the icon in it is half as wide. */
  square?: number;
}

// A category's icon on its round badge: a pale wash of its own colour with the icon in a deep shade of it (see
// categoryTone), so categories read apart in a list. An emoji keeps the phone's own colours. A colour that is not a hex
// value gets the plain badge.
export function CategoryIcon({ name, color, square = ROW_ICON }: Props) {
  const tone = categoryTone(color);
  return (
    <IconBadge size={square} fill={tone?.fill}>
      <CategoryGlyph
        name={name}
        size={Math.round((square * ROW_GLYPH) / ROW_ICON)}
        color={tone ? tone.glyph : badgeInk()}
      />
    </IconBadge>
  );
}
