import { View } from 'react-native';
import { CategoryGlyph } from '@/components/CategoryGlyph';
import { theme } from '@/constants/theme';
import { homeRow } from './homeRow';

/**
 * The line icon at the start of a Home row. All of Home's icons are the one blue, so the page keeps to its ink, the
 * logo's sky and the coral of today; a category's own colour is for the lists and charts that compare categories.
 */
export function HomeMark({ name }: { name: string }) {
  return (
    <View style={homeRow.mark}>
      <CategoryGlyph name={name} size={20} color={theme.colors.link} />
    </View>
  );
}
