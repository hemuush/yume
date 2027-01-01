import { CategoryGlyph } from '@/components/CategoryGlyph';
import { badgeInk, IconBadge, type BadgeTone } from '@/components/IconBadge';
import { ROW_GLYPH } from '@/components/rowMetrics';

/** The badge at the start of a Home row: sky, or in the tone of what the row says. */
export function HomeMark({ name, tone = 'plain' }: { name: string; tone?: BadgeTone }) {
  return (
    <IconBadge tone={tone}>
      <CategoryGlyph name={name} size={ROW_GLYPH} color={badgeInk(tone)} />
    </IconBadge>
  );
}
