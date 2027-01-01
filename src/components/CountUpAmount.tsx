import type { TextProps } from 'react-native';
import { formatMoneyDisplay } from '@/lib/money';
import { FadingText } from './FadingText';

interface Props extends Omit<TextProps, 'children'> {
  /** Amount in minor units, same as formatMoney. */
  minor: number;
  currency?: string;
}

/**
 * A money figure. It shows the real amount at once, and a new one fades in. Figures do not roll or count up, which kept
 * JavaScript busy re-measuring auto-fit text on every frame.
 * Kept as its own component so every figure formats the same way.
 */
export function CountUpAmount({ minor, currency, ...rest }: Props) {
  const text = formatMoneyDisplay(minor, currency);
  return <FadingText text={text} accessibilityLabel={text} {...rest} />;
}
