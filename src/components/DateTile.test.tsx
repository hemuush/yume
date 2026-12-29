import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { DateTile } from './DateTile';

// Rows give the tile 40 dp. The four letters en-IN writes for September ("SEPT") need 32 dp of the 28 there were, so every
// tile of that month broke into "SEP" over "T" at the normal text size.
it('keeps the month to three letters, with room for them at larger text', async () => {
  await render(<DateTile iso="2026-09-05" />);
  const month = screen.getByText('SEP');
  expect(screen.getByText('05')).toBeTruthy();
  expect(month.props.maxFontSizeMultiplier).toBeLessThanOrEqual(1.3);
  const tile = StyleSheet.flatten(month.parent!.props.style);
  expect(40 - 2 * tile.paddingHorizontal).toBeGreaterThanOrEqual(35);
});
