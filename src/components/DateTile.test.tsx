import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { DateTile } from './DateTile';

// A row gives the tile 36 dp. The month is written as everywhere else, and September's four letters ("Sept" in en-IN)
// must not break into "Sep" over "t": at 0.6 of the font size each, they fit at the largest size the tile lets them grow to.
it('writes the month as the rest of the app does, with room for its four letters at larger text', async () => {
  await render(<DateTile iso="2026-09-05" />);
  const month = screen.getByText('Sept');
  expect(screen.getByText('5')).toBeTruthy();
  const { maxFontSizeMultiplier, style } = month.props;
  const { minWidth, paddingHorizontal = 0 } = StyleSheet.flatten(month.parent!.props.style);
  expect(4 * 0.6 * StyleSheet.flatten(style).fontSize * maxFontSizeMultiplier).toBeLessThanOrEqual(
    minWidth - 2 * paddingHorizontal
  );
});
