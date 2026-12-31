import type { SharedValue } from 'react-native-reanimated';
import {
  createContext,
  useCallback,
  forwardRef,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  BackHandler,
  Keyboard,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type TextInputProps,
  type TextInputInstance,
  ViewInstance,
} from 'react-native';
import { KeyboardController, type KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FormInput } from '@/components/FormInput';
import { TextInput } from '@/components/Text';
import { PrimaryButton } from '@/components/PrimaryButton';
import { RevealContext } from '@/components/revealContext';
import { NavBarShade } from '@/components/NavBarShade';
import { SCREEN } from '@/components/screenStyles';
import { theme } from '@/constants/theme';
import { PadButton } from '@/components/AmountPad';
import { applyPadKey, type PadKey, ungroupAmount } from '@/lib/padMath';
import { themedStyles } from '@/theme/themedStyles';
import { useReduceMotion } from '@/hooks/useReduceMotion';

/** What the docked pad edits: the focused field's current text and how to change it. */
interface AmountSlot {
  value: string;
  onChangeText: (value: string) => void;
  decimal: boolean;
  places?: number;
  maxLength?: number;
}

interface PadHost {
  open: (
    id: string,
    input: RefObject<TextInputInstance | null>,
    slot: MutableRefObject<AmountSlot>,
    node: RefObject<ViewInstance | null>
  ) => void;
  close: (id: string) => void;
  /** Brings something a field says (why it is wrong) into view; returns the undo. */
  reveal: (node: RefObject<ViewInstance | null>) => () => void;
  /** Lists a field so the pad's Next key can reach it; returns the undo. */
  register: (id: string, node: RefObject<ViewInstance | null>, focus: () => void) => () => void;
}

interface PadField {
  node: RefObject<ViewInstance | null>;
  focus: () => void;
}

const PadHostContext = createContext<PadHost | null>(null);
export function AmountPadHostProvider({ value, children }: { value: PadHost; children: ReactNode }) {
  return (
    <PadHostContext.Provider value={value}>
      <RevealContext.Provider value={value.reveal}>{children}</RevealContext.Provider>
    </PadHostContext.Provider>
  );
}

const ROWS: PadKey[][] = [
  ['7', '8', '9'],
  ['4', '5', '6'],
  ['1', '2', '3'],
  ['.', '0', 'back'],
];

/**
 * State behind a docked number pad: wrap the tree in `AmountPadHostProvider value={host}`, render `pad`
 * where the keyboard would be, spread `scrollProps` on the scroll view (it scrolls the field clear).
 */
export function useAmountPadHost(scrollY?: SharedValue<number>) {
  const reduceMotion = useReduceMotion();
  const [active, setActive] = useState<{
    id: string;
    slot: MutableRefObject<AmountSlot>;
    node: RefObject<ViewInstance | null>;
  } | null>(null);
  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null);
  // Every amount field on this page, in the order they mounted (the fallback order for Next).
  const fields = useRef(new Map<string, PadField>());
  const [fieldCount, setFieldCount] = useState(0);
  const scrollOffset = useRef(0);
  // Android can keep the previous field's IME visible even when the new input
  // has showSoftInputOnFocus=false. Dismiss it without blurring the amount field.
  const owner = useRef<{ id: string; input: RefObject<TextInputInstance | null> } | null>(null);
  const [waiting, setWaiting] = useState(false);
  const hideIme = useCallback(() => {
    if (!KeyboardController?.isVisible?.()) {
      setWaiting(false);
      return;
    }
    setWaiting(true);
    const requested = owner.current;
    void KeyboardController.dismiss({ keepFocus: true, animated: false }).then(() => {
      if (owner.current === requested) setWaiting(false);
    });
  }, []);
  useEffect(() => {
    const hidden = Keyboard.addListener('keyboardDidHide', () => setWaiting(false));
    const shown = Keyboard.addListener('keyboardDidShow', () => {
      // A delayed show from a previous text field must not cancel the new pad.
      if (owner.current?.input.current?.isFocused?.()) hideIme();
      else {
        owner.current = null;
        setActive(null);
      }
    });
    return () => {
      hidden.remove();
      shown.remove();
    };
  }, [hideIme]);

  useEffect(() => {
    if (!active || !waiting) return;
    // Some Android keyboards skip the final hide callback on a focus change.
    const timer = setTimeout(() => {
      if (!Keyboard.isVisible()) setWaiting(false);
    }, 600);
    return () => clearTimeout(timer);
  }, [active, waiting]);

  /** Scrolls `node` clear of the header and of what is docked below; returns a way to drop the measurement. */
  const scrollIntoView = useCallback(
    (node: RefObject<ViewInstance | null>) => {
      let current = true;
      // Give the scroll view time to resize for the pad before measuring.
      const timer = setTimeout(() => {
        const scroll = scrollRef.current;
        const target = node.current;
        if (!scroll || !target) return;
        (scroll as unknown as ViewInstance).measureInWindow((_sx, sy, _sw, sh) => {
          if (!current) return;
          target.measureInWindow((_fx, fy, _fw, fh) => {
            if (!current) return;
            const margin = 16;
            if (fy < sy + margin) {
              scroll.scrollTo({
                y: Math.max(0, (scrollY?.get() ?? scrollOffset.current) - (sy + margin - fy)),
                animated: !reduceMotion,
              });
            } else if (fy + fh > sy + sh - margin) {
              scroll.scrollTo({
                y: (scrollY?.get() ?? scrollOffset.current) + (fy + fh - (sy + sh) + margin),
                animated: !reduceMotion,
              });
            }
          });
        });
      }, 120);
      return () => {
        current = false;
        clearTimeout(timer);
      };
    },
    [reduceMotion, scrollY]
  );

  useLayoutEffect(() => {
    if (!active || waiting) return;
    return scrollIntoView(active.node);
  }, [active, waiting, scrollIntoView]);

  const host = useMemo<PadHost>(() => {
    return {
      open: (id, input, slot, node) => {
        owner.current = { id, input };
        hideIme();
        setActive({ id, slot, node });
      },
      close: (id) => {
        if (owner.current?.id === id) owner.current = null;
        setActive((cur) => (cur?.id === id ? null : cur));
      },
      reveal: scrollIntoView,
      register: (id, node, focus) => {
        fields.current.set(id, { node, focus });
        setFieldCount(fields.current.size);
        return () => {
          fields.current.delete(id);
          setFieldCount(fields.current.size);
        };
      },
    };
  }, [hideIme, scrollIntoView]);

  /**
   * Moves to the amount field after `id` (by where they sit on screen, top to bottom, left to right), or closes the
   * pad from the last one. Fields that cannot be measured keep the order they mounted in.
   */
  const goNext = useCallback(async (id: string) => {
    const requested = owner.current;
    if (requested?.id !== id) return;
    const entries = [...fields.current.entries()];
    const placed = await Promise.all(
      entries.map(
        ([key, field]) =>
          new Promise<{ key: string; field: PadField; x: number; y: number } | null>((resolve) => {
            const node = field.node.current;
            if (!node || typeof node.measureInWindow !== 'function') return resolve(null);
            node.measureInWindow((x, y) => resolve({ key, field, x, y }));
          })
      )
    );
    // Measurement is asynchronous. Never steal focus from a later tap or a reopened sheet.
    if (owner.current !== requested) return;
    const ordered = placed.every((item) => item !== null)
      ? (placed as { key: string; field: PadField; x: number; y: number }[])
          // Fields within a few points of the same height are one row: left to right.
          .sort((a, b) => (Math.abs(a.y - b.y) < 8 ? a.x - b.x : a.y - b.y))
          .map(({ key, field }) => ({ key, field }))
      : entries.map(([key, field]) => ({ key, field }));
    const next = ordered[ordered.findIndex((item) => item.key === id) + 1];
    if (next && fields.current.get(next.key) === next.field) next.field.focus();
    else Keyboard.dismiss();
  }, []);

  const scrollProps = {
    ref: scrollRef,
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollOffset.current = e.nativeEvent.contentOffset.y;
    },
    scrollEventThrottle: 16,
  };
  const pad =
    active && !waiting ? (
      <NumberPad slot={active.slot} onNext={fieldCount > 1 ? () => void goNext(active.id) : undefined} />
    ) : null;
  return { host, pad, scrollProps };
}

type ScrollProps = ReturnType<typeof useAmountPadHost>['scrollProps'];

/** A whole screen's host: the content above, the pad docked under it while an amount field has focus. */
export function AmountPadDock({
  children,
  scrollY,
  navShade = false,
}: {
  scrollY?: SharedValue<number>;
  /** A pushed screen: the page colour behind the navigation buttons while the pad is away. */
  navShade?: boolean;
  children: (scrollProps: ScrollProps, padVisible: boolean) => ReactNode;
}) {
  const { host, pad, scrollProps } = useAmountPadHost(scrollY);
  const insets = useSafeAreaInsets();
  const padVisible = !!pad;
  useEffect(() => {
    if (!padVisible) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      Keyboard.dismiss();
      return true;
    });
    return () => back.remove();
  }, [padVisible]);
  return (
    <AmountPadHostProvider value={host}>
      <View style={styles.dockContent}>{children(scrollProps, padVisible)}</View>
      {pad && <View style={[styles.screenDock, { paddingBottom: 12 + insets.bottom }]}>{pad}</View>}
      {!pad && navShade && <NavBarShade />}
    </AmountPadHostProvider>
  );
}

function NumberPad({ slot, onNext }: { slot: MutableRefObject<AmountSlot>; onNext?: () => void }) {
  const press = (key: PadKey) => {
    const { value, onChangeText, decimal, places, maxLength } = slot.current;
    if (key === '.' && !decimal) return;
    const next = applyPadKey(value, key, places);
    if (key !== 'back' && maxLength != null && next.length > maxLength) return;
    if (next !== value) onChangeText(next);
  };
  return (
    <View>
      {ROWS.map((row, r) => (
        <View key={r} style={[styles.row, r > 0 && styles.ruled]}>
          {row.map((key) =>
            key === '.' && !slot.current.decimal ? (
              <View key={key} style={styles.gap} />
            ) : (
              <PadButton
                key={key}
                padKey={key}
                compact
                onPress={() => press(key)}
                onLongPress={key === 'back' ? () => slot.current.onChangeText('') : undefined}
              />
            )
          )}
        </View>
      ))}
      {/* Next only when the page has more than one amount field: it walks down them, so a form of three amounts
          is filled without reaching up to tap each. */}
      <View style={styles.actions}>
        <PrimaryButton
          title="Done"
          variant={onNext ? 'secondary' : 'primary'}
          style={styles.done}
          onPress={() => Keyboard.dismiss()}
        />
        {onNext && <PrimaryButton title="Next" style={styles.done} onPress={onNext} />}
      </View>
    </View>
  );
}

interface Props extends Omit<TextInputProps, 'keyboardType' | 'inputMode' | 'showSoftInputOnFocus'> {
  /** Omit for a bare input that brings its own styling and label. */
  label?: string;
  /** Why this field's figure is refused, said under it. Needs a label. */
  error?: string | null;
  /** False for whole numbers only — months, days, counts. */
  decimal?: boolean;
  /** Digits after the point, where money's two are too few (fund units, a price per unit). */
  places?: number;
}

/**
 * A number field (money, rates, months, days) that never opens the phone keyboard: focus docks Yume's pad
 * (see `useAmountPadHost`) so Save stays in view. Outside a host it falls back to a plain numeric input.
 */
export const AmountField = forwardRef<TextInputInstance, Props>(function AmountField(
  { label, error, decimal = true, places, value, onChangeText, onFocus, onBlur, style, ...rest },
  ref
) {
  const host = useContext(PadHostContext);
  const id = useId();
  const wrapRef = useRef<ViewInstance>(null);
  // Every way in (the pad, a paste, a hardware keyboard) hands on a figure without grouping commas.
  const change = (next: string) => onChangeText?.(ungroupAmount(next));
  const inputRef = useRef<TextInputInstance | null>(null);
  const setInput = (node: TextInputInstance | null) => {
    inputRef.current = node;
    if (typeof ref === 'function') ref(node);
    else if (ref) ref.current = node;
  };
  const slot = useRef<AmountSlot>({ value: '', onChangeText: () => {}, decimal, maxLength: rest.maxLength });
  useLayoutEffect(() => {
    slot.current = {
      value: value ?? '',
      onChangeText: (next) => {
        // Another key can arrive before React commits the controlled input.
        slot.current.value = next;
        change(next);
      },
      decimal,
      places,
      maxLength: rest.maxLength,
    };
  });

  useEffect(() => () => host?.close(id), [host, id]);
  const enabled = rest.editable !== false && !rest.readOnly;
  useEffect(() => {
    if (enabled) return host?.register(id, wrapRef, () => inputRef.current?.focus());
    host?.close(id);
  }, [enabled, host, id]);

  const hostProps = host
    ? {
        showSoftInputOnFocus: false,
        onFocus: (e: Parameters<NonNullable<TextInputProps['onFocus']>>[0]) => {
          host.open(id, inputRef, slot, wrapRef);
          onFocus?.(e);
        },
        onBlur: (e: Parameters<NonNullable<TextInputProps['onBlur']>>[0]) => {
          host.close(id);
          onBlur?.(e);
        },
      }
    : { keyboardType: decimal ? ('decimal-pad' as const) : ('number-pad' as const), onFocus, onBlur };

  return (
    <View ref={wrapRef} collapsable={false}>
      {label === undefined ? (
        <TextInput
          ref={setInput}
          value={value}
          onChangeText={change}
          style={style}
          {...hostProps}
          {...rest}
        />
      ) : (
        <FormInput
          ref={setInput}
          label={label}
          error={error}
          value={value}
          onChangeText={change}
          style={[styles.figure, style]}
          {...hostProps}
          {...rest}
        />
      )}
    </View>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    dockContent: { flex: 1 },
    screenDock: {
      paddingHorizontal: SCREEN.gutter,
      paddingTop: 2,
      backgroundColor: theme.colors.background,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.borderSoft,
    },
    // As in AmountPad: digits keep their places in a right-to-left language.
    row: { flexDirection: 'row', direction: 'ltr' },
    ruled: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.borderSoft },
    actions: { flexDirection: 'row', gap: 12, marginTop: 8 },
    gap: { flex: 1 },
    done: { flex: 1, paddingVertical: 12 },
    figure: { fontVariant: ['tabular-nums'] },
  })
);
