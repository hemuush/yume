import { useState } from 'react';
import { HalfTurn } from '@/components/HalfTurn';
import { Pressable, View } from 'react-native';
import { ModalSheet } from '@/components/ModalSheet';
import MaterialCommunityIcons from '@/components/MaterialCommunityIcons';
import { theme } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import { Account } from '@/types';
import { styles } from '@/features/add/add.styles';
import { withPressed } from '@/lib/pressed';
import { AccountPickList } from '@/features/add/components/AccountPickList';
import { TransferCard } from '@/features/add/components/TransferCard';

/**
 * Tapping either row opens its account picker. To excludes the From account.
 */
export function TransferAccounts({
  fromOptions,
  accounts,
  fromId,
  toId,
  onPickFrom,
  onPickTo,
}: {
  /** Accounts money can leave: every one, for a transfer. */
  fromOptions: Account[];
  accounts: Account[];
  fromId: string | null;
  toId: string | null;
  onPickFrom: (id: string) => void;
  onPickTo: (id: string) => void;
}) {
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);
  // Each swap turns the arrows half way round, so the change of direction is seen.
  const [swaps, setSwaps] = useState(0);
  const from = accounts.find((a) => a.id === fromId);
  const to = accounts.find((a) => a.id === toId);
  const canSwap = !!fromId && !!toId && fromOptions.some((a) => a.id === toId);
  const options = picking === 'from' ? fromOptions : accounts.filter((a) => a.id !== fromId);
  return (
    <View style={styles.transfer}>
      <View style={styles.transferRows}>
        <TransferCard label="From" account={from} onPress={() => setPicking('from')} />
        <View style={styles.transferDivider} />
        <TransferCard label="To" account={to} onPress={() => setPicking('to')} />
      </View>
      {canSwap && (
        <Pressable
          onPress={() => {
            haptics.tap();
            setSwaps((n) => n + 1);
            onPickFrom(toId!);
            onPickTo(fromId!);
          }}
          style={withPressed(styles.swapBtn)}
          accessibilityRole="button"
          accessibilityLabel="Swap From and To"
          accessibilityHint="Reverses the transfer direction"
        >
          <HalfTurn turns={swaps}>
            <MaterialCommunityIcons name="swap-vertical" size={20} color={theme.colors.textPrimary} />
          </HalfTurn>
        </Pressable>
      )}
      <ModalSheet
        size="compact"
        visible={picking !== null}
        onClose={() => setPicking(null)}
        title={picking === 'from' ? 'Move from' : 'Move to'}
      >
        <AccountPickList
          accounts={options}
          activeId={picking === 'from' ? fromId : toId}
          onPick={(id) => {
            if (picking === 'from') {
              // Moving it out of the account it was going to turns the transfer round.
              if (id === toId && fromId) onPickTo(fromId);
              onPickFrom(id);
            } else onPickTo(id);
            setPicking(null);
          }}
        />
      </ModalSheet>
    </View>
  );
}
