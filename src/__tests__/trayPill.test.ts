/**
 * The highlight of a switch is drawn first and its labels after it. On Android a view with `elevation` is drawn above
 * its later siblings, so an elevated highlight covers the picked label.
 */
import { theme } from '@/constants/theme';

it('lifts the picked pill with a drawn shadow, never with elevation', () => {
  expect(theme.shadow.tray).toEqual({ boxShadow: expect.any(String) });
});
