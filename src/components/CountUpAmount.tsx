import { TextProps } from 'react-native';
import { Text } from '@/components/Text';
import { formatMoneyDisplay } from '@/lib/money';

interface Props extends TextProps {
  /** Amount in minor units, same as formatMoney. */
  minor: number;
  currency?: string;
}

/**
 * A money figure. It shows the real amount at once and changes to a new one at once: figures no longer roll or
 * count up, which kept JavaScript busy re-measuring auto-fit text on every frame and made screens feel heavy.
 * Kept as its own component so every figure formats the same way.
 */
export function CountUpAmount({ minor, currency, style, ...rest }: Props) {
  const text = formatMoneyDisplay(minor, currency);
  return (
    <Text style={style} accessibilityLabel={text} {...rest}>
      {text}
    </Text>
  );
}
