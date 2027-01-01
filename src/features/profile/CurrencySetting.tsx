import { memo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Collapsible } from '@/components/Collapsible';
import { Text } from '@/components/Text';
import { SettingsRow } from '@/components/SettingsRow';
import { screenStyles as h } from '@/components/screenStyles';
import { SUPPORTED_CURRENCIES } from '@/db/settings';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { withPressedTint } from '@/lib/pressed';
import { useAccent } from '@/theme/AccentContext';
import { styles } from './profile.styles';

/**
 * The default-currency row. The list is long, so the row expands in place to show it; whether it is open is this part's
 * own state, so opening it draws the row and the list, not the whole Settings page.
 */
export const CurrencySetting = memo(function CurrencySetting({
  currency,
  loaded,
  unavailable,
  locked,
  onSelect,
}: {
  currency: string;
  /** The currency has been read; until then the row shows none. */
  loaded: boolean;
  /** Reading it failed. */
  unavailable: boolean;
  /** Something holds amounts in it, so it can’t change. */
  locked: boolean;
  onSelect: (code: string) => void;
}) {
  const { accent } = useAccent();
  // A pick-one list has nothing left to do once you've made the one choice.
  const [open, setOpen] = useState(false);
  const [warm, setWarm] = useState(false);
  return (
    <>
      <SettingsRow
        compact
        divider
        icon="currency-inr"
        tone="sky"
        label="Default currency"
        sub={
          locked
            ? 'Can’t change while loans, goals, budgets or Friends & family use it'
            : 'New accounts and displayed amounts'
        }
        value={loaded ? currency : unavailable ? 'Unavailable' : undefined}
        onPressIn={() => setWarm(true)}
        onPress={
          locked
            ? undefined
            : () => {
                haptics.tap();
                setOpen((v) => !v);
              }
        }
        expanded={locked ? undefined : open}
      />
      <Collapsible open={open && !locked} warm={warm} estimate={240}>
        {() => (
          <View style={styles.accordionBody}>
            <Text style={styles.pickerHint}>
              Accounts keep the currency they were made with. Totals add up only the ones in this currency.
            </Text>
            {SUPPORTED_CURRENCIES.map((c, i) => (
              <Pressable
                key={c.code}
                style={withPressedTint(accent, styles.pickerRow)}
                onPress={() => {
                  setOpen(false);
                  onSelect(c.code);
                }}
                accessibilityRole="radio"
                accessibilityLabel={`${c.label}, ${c.code}`}
                accessibilityState={{ selected: currency === c.code, checked: currency === c.code }}
              >
                {i > 0 && <View style={[h.rowRule, styles.pickerRule]} />}
                <View style={styles.codeBubble}>
                  <Text style={styles.codeText}>{c.code}</Text>
                </View>
                <Text style={[h.title, { flex: 1 }]}>{c.label}</Text>
                {currency === c.code && <Feather name="check" size={18} color={theme.colors.link} />}
              </Pressable>
            ))}
          </View>
        )}
      </Collapsible>
    </>
  );
});
