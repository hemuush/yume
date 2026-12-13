import { DURATIONS, EASE_OUT } from '@/lib/motionTimings';
import { useCallback, useContext, useId, useLayoutEffect, useRef, useState } from 'react';
import { SheetFlowContext } from './SheetFlow';
import { useKeyboardOpen } from './useKeyboardOpen';
import {
  Dimensions,
  Keyboard,
  View,
  Modal,
  Pressable,
  Animated,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { Text } from '@/components/Text';
import { SheetSurfaceProvider } from './SheetSurface';
import Feather from '@expo/vector-icons/Feather';
import { KeyboardAvoidingView, KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ModalSafeArea } from './ModalSafeArea';
import { dialogWidth, sheetWidth } from './ColumnFrame';
import { theme } from '@/constants/theme';
import { usePressScale } from '@/hooks/usePressScale';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useSwipeToClose } from '@/hooks/useSwipeToClose';
import { AmountPadHostProvider, useAmountPadHost } from '@/components/AmountField';
import { themedStyles, themedValue } from '@/theme/themedStyles';

// The footer bar and text link live in SheetActions; they are still exported from here.
export { SheetFooter, SheetLink } from './SheetActions';

/**
 * How much taller than its own content a page in a flow may be held, so it does not jump to the height of a taller
 * page. Beyond this the page shrinks to fit rather than sit mostly empty.
 */
const FLOW_STRETCH = 16;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface Props {
  visible: boolean;
  onClose: () => void;
  title?: string;
  /** A quieter line under the title — a count, a date range, etc. */
  subtitle?: string;
  children: React.ReactNode;
  /** Bottom-anchored sheet or centred dialog, both with a stationary dimmed backdrop. */
  variant?: 'sheet' | 'center';
  size?: 'compact' | 'standard' | 'expanded';
  /** Compact styling shared by Home and Activity's linked sheets. */
  ledgerStyle?: boolean;
  dismissible?: boolean;
  /**
   * Take the swipe-down only from the header, not the whole sheet: for a sheet with its own tall vertical list inside
   * (`scrollable={false}` and a FlatList), whose upward scroll would otherwise close the sheet.
   */
  swipeFromHeader?: boolean;
  backLabel?: string;
  /** A root page in a SheetFlow; child tasks with backLabel join the flow automatically. */
  flowPage?: boolean;
  /**
   * Shared pages can grow slightly toward the tallest measured page. Pages with a Back button default
   * to 'own', fitting their content without contributing to the shared height.
   */
  flowHeight?: 'shared' | 'own';
  /** Set false for short dialogs whose content should not scroll. */
  scrollable?: boolean;
  /** The ✕ that closes it, top-right. On by default — it's what replaced every Cancel button. */
  showClose?: boolean;
  /**
   * A pinned action bar. Switches the modal to three bands (header, scrolling content, `footer`
   * padded past the system nav bar) so the main action never scrolls away. Works for sheet and dialog.
   */
  footer?: React.ReactNode;
  /** A dialog's strip along its top edge, like a StripCard's: what it is about (coral for a delete). */
  strip?: string;
}

/**
 * Every modal goes through here: backdrop tap, ✕ or Android back closes it; the keyboard pushes the sheet
 * up; bottom padding clears the gesture/nav bar. The themed header, neutral body and pinned action tray
 * share the main screens' palette.
 */
export function ModalSheet(props: Props) {
  const flow = useContext(SheetFlowContext);
  return flow && (props.flowPage || props.backLabel) ? (
    <FlowPage {...props} />
  ) : (
    <StandaloneSheet {...props} />
  );
}

// Android dismisses its own keyboard first. Give the docked pad the same Back behavior.
function useSheetBack(close: () => void) {
  const padOpenRef = useRef(false);
  const requestClose = useCallback(() => {
    if (padOpenRef.current) Keyboard.dismiss();
    else close();
  }, [close]);
  return { padOpenRef, requestClose };
}

function FlowPage(props: Props) {
  const flow = useContext(SheetFlowContext)!;
  const { register } = flow;
  const id = useId();
  const { visible, dismissible = true, onClose } = props;
  const [visited, setVisited] = useState(visible);
  const close = useCallback(() => {
    if (dismissible) {
      Keyboard.dismiss();
      onClose();
    }
  }, [dismissible, onClose]);
  const { padOpenRef, requestClose } = useSheetBack(close);
  useLayoutEffect(() => {
    if (visible) {
      setVisited(true);
      return register(id, requestClose);
    }
  }, [visible, id, register, requestClose]);
  if (!visible && !visited) return null;
  return (
    <View
      style={[StyleSheet.absoluteFill, !visible && { display: 'none' }]}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
      pointerEvents={visible ? 'auto' : 'none'}
    >
      <ModalSheetBody {...props} padOpenRef={padOpenRef} variant="sheet" size="expanded" onClose={close} />
    </View>
  );
}

function StandaloneSheet(props: Props) {
  const { visible, onClose, dismissible = true } = props;
  const close = () => {
    if (dismissible) {
      Keyboard.dismiss();
      onClose();
    }
  };
  const { padOpenRef, requestClose } = useSheetBack(close);
  const reduceMotion = useReduceMotion();
  return (
    <Modal
      visible={visible}
      // Always 'fade', never 'slide': RN's <Modal> animates backdrop and sheet as one unit, so 'slide'
      // leaves the backdrop short of full-screen early on, so the real screen shows through at full brightness.
      animationType={reduceMotion ? 'none' : 'fade'}
      transparent
      onRequestClose={requestClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {/* A fresh SafeAreaProvider: on Android a <Modal> is its own window,
          which the root provider in app/_layout.tsx doesn’t measure — without
          this, useSafeAreaInsets() reads { bottom: 0 } inside here and every
          sheet’s footer buttons end up clipped behind the system nav bar. */}
      {/* No KeyboardProvider here: the root one already follows a Modal’s window. A second provider shares the
          Activity’s window insets and, when it unmounts, leaves the screen underneath with a stale keyboard gap. */}
      <ModalSafeArea>
        <SheetSurfaceProvider value>
          <ModalSheetBody {...props} padOpenRef={padOpenRef} onClose={close} />
        </SheetSurfaceProvider>
      </ModalSafeArea>
    </Modal>
  );
}

/** The sheet has no coloured header wash any more: it is plain white. Kept so each sheet still marks where it was. */
function SheetWash() {
  return null;
}

function ModalCloseButton({
  onClose,
  disabled,
  label = 'Close',
  back = false,
  ledgerStyle = false,
}: {
  onClose: () => void;
  disabled: boolean;
  label?: string;
  back?: boolean;
  ledgerStyle?: boolean;
}) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale();
  return (
    <AnimatedPressable
      style={[styles.closeBtn, ledgerStyle && styles.ledgerClose, animatedStyle, disabled && styles.disabled]}
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={onClose}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Feather
        name={back ? 'arrow-left' : 'x'}
        size={ledgerStyle ? 17 : 20}
        color={theme.colors.textPrimary}
      />
    </AnimatedPressable>
  );
}

/**
 * How a sheet arrives: it rises a short way into place while the Modal's own fade brings in the backdrop, so it settles
 * instead of appearing. A plain transform on the surface (native driver): it moves nothing in the layout, which is what
 * the Reanimated entering animation that was here once got wrong (see the note by SHEET_SHADOW). With reduce motion on it
 * is already in place.
 */
function useRise(distance: number, drag?: Animated.Value) {
  const reduceMotion = useReduceMotion();
  const [y] = useState(() => new Animated.Value(reduceMotion ? 0 : distance));
  useLayoutEffect(() => {
    if (reduceMotion) {
      y.setValue(0);
      return;
    }
    const run = Animated.timing(y, {
      toValue: 0,
      duration: DURATIONS.standard,
      isInteraction: false,
      easing: EASE_OUT,
      useNativeDriver: true,
    });
    run.start();
    return () => run.stop();
  }, [reduceMotion, y]);
  return { transform: drag ? [{ translateY: y }, { translateY: drag }] : [{ translateY: y }] };
}

function ModalSheetBody({
  padOpenRef,
  onClose,
  title,
  subtitle,
  children,
  variant = 'sheet',
  scrollable = true,
  showClose = true,
  footer,
  strip,
  size = 'standard',
  ledgerStyle = false,
  dismissible = true,
  swipeFromHeader = false,
  backLabel,
  flowPage,
  flowHeight = backLabel ? 'own' : 'shared',
  visible,
}: Props & { padOpenRef: React.RefObject<boolean> }) {
  const flow = useContext(SheetFlowContext);
  const inFlow = !!flow && (!!backLabel || flowPage);
  const sharesHeight = inFlow && flowHeight === 'shared';
  const insets = useSafeAreaInsets();
  // With the keyboard up it already covers the nav bar, so the footer needs no extra bottom inset.
  const keyboardUp = useKeyboardOpen();
  const { height, fontScale } = useWindowDimensions();
  // The keyboard library places the sheet by the window's height. In a translucent-bar Modal that height leaves out the
  // status bar the window really covers, so the sheet stopped that much (about a status bar) short of the keyboard.
  // Only when the gap is about that size: in split-screen or a small window the window is far shorter than the screen
  // for reasons that have nothing to do with the bars, and shifting the keyboard line by all of it hides the sheet.
  const barGap = Dimensions.get('screen').height - height;
  const keyboardOffset = barGap > 0 && barGap <= insets.top + insets.bottom + 8 ? -barGap : 0;
  const maxHeight =
    height < 640 || fontScale > 1.2 || size === 'expanded' ? '94%' : size === 'compact' ? '78%' : '90%';
  const isSheet = variant === 'sheet';
  // A bottom sheet can be dragged down to close; a page inside a flow (it has a back arrow) is left for the arrow.
  const swipe = useSwipeToClose({
    enabled: visible && isSheet && dismissible && !backLabel,
    onClose,
    visible,
  });
  // The dim behind a sheet lightens as it is dragged down.
  const backdropFade = isSheet
    ? {
        opacity: swipe.drag.interpolate({
          inputRange: [0, 400],
          outputRange: [1, 0.15],
          extrapolate: 'clamp',
        }),
      }
    : undefined;
  const rise = useRise(isSheet ? 24 : 8, isSheet ? swipe.drag : undefined);
  const viewportHeight = flow?.viewportHeight ? Math.min(height, flow.viewportHeight) : height;
  // What this page needs on its own: header, content and footer as laid out. A page shared with a flow is held at
  // most FLOW_STRETCH above it, so a short page after a tall one is not left mostly empty.
  const [bands, setBands] = useState({ header: 0, content: 0, footer: 0 });
  const setBand = useCallback((band: 'header' | 'content' | 'footer', size: number) => {
    const rounded = Math.round(size);
    setBands((previous) => (previous[band] === rounded ? previous : { ...previous, [band]: rounded }));
  }, []);
  const footerHeight = footer !== undefined ? bands.footer : keyboardUp ? 0 : insets.bottom;
  const naturalHeight =
    bands.header > 0 && bands.content > 0 && (footer === undefined || bands.footer > 0)
      ? bands.header + bands.content + footerHeight
      : 0;
  const flowFrame = sharesHeight
    ? {
        minHeight: Math.min(
          flow.minimumHeight,
          Math.max(0, ((viewportHeight - insets.top - 8) * parseFloat(maxHeight)) / 100),
          naturalHeight > 0 ? naturalHeight + FLOW_STRETCH : 0
        ),
      }
    : undefined;
  const stripView = !isSheet && strip ? <View style={[styles.strip, { backgroundColor: strip }]} /> : null;

  // The pad an AmountField docks under the sheet, in place of the phone keyboard.
  const { host, pad, scrollProps: scrollTracking } = useAmountPadHost();
  const hasPad = !!pad;
  useLayoutEffect(() => {
    padOpenRef.current = visible && hasPad;
  }, [visible, hasPad, padOpenRef]);
  // A pinned footer means the three-band layout (fixed header / scrolling body / fixed footer). A scrolling
  // sheet always uses it: the single-column scroll can be taller than its content and strand the sheet.
  const framed = footer !== undefined || scrollable;

  // Title and subtitle on the left, the ✕ on the right — or just the ✕ for a
  // sheet that opens on its own card instead of a title.
  const header =
    title || subtitle || showClose || backLabel ? (
      <View style={[styles.header, ledgerStyle && styles.ledgerHeader]}>
        {backLabel && (
          <ModalCloseButton
            onClose={onClose}
            disabled={!dismissible}
            label={backLabel}
            back
            ledgerStyle={ledgerStyle}
          />
        )}
        <View style={styles.headerText}>
          {title ? (
            <Text accessibilityRole="header" style={[styles.title, ledgerStyle && styles.ledgerTitle]}>
              {title}
            </Text>
          ) : null}
          {subtitle ? (
            <Text style={[styles.subtitle, ledgerStyle && styles.ledgerSubtitle]}>{subtitle}</Text>
          ) : null}
        </View>
        {showClose && !backLabel && (
          <ModalCloseButton onClose={onClose} disabled={!dismissible} ledgerStyle={ledgerStyle} />
        )}
      </View>
    ) : null;

  // Centered dialog with a pinned footer.
  if (framed && !isSheet) {
    return (
      <AmountPadHostProvider value={host}>
        <View style={styles.flex}>
          <Pressable
            style={styles.backdrop}
            disabled={!dismissible}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
          />
          <KeyboardAvoidingView
            behavior="padding"
            // Only while the keyboard is really up: the library starts from the last keyboard height it saw, and a
            // stale one (an earlier sheet closed while the keyboard was moving) lifted the sheet off the bottom.
            enabled={keyboardUp}
            keyboardVerticalOffset={keyboardOffset}
            style={[
              styles.flex,
              styles.alignCenter,
              {
                paddingTop: insets.top + 12,
                paddingBottom: (keyboardUp ? 0 : insets.bottom) + 12,
                paddingHorizontal: 24,
              },
            ]}
            pointerEvents="box-none"
          >
            <Animated.View
              testID="sheet-surface"
              style={[
                styles.dialog,
                styles.dialogFramed,
                dialogWidth,
                { maxHeight },
                ledgerStyle && styles.ledgerSurface,
                rise,
              ]}
            >
              <SheetWash />
              {stripView}
              <View style={styles.framedPad}>{header}</View>
              <KeyboardAwareScrollView
                {...scrollTracking}
                style={styles.framedBody}
                contentContainerStyle={styles.framedDialogContent}
                bottomOffset={footer === undefined ? 24 : bands.footer + 16}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                {children}
              </KeyboardAwareScrollView>
              <View
                onLayout={(event) => setBand('footer', event.nativeEvent.layout.height)}
                style={[styles.framedDialogFooter, { paddingBottom: pad ? 10 : 16 }]}
              >
                {footer}
              </View>
              {pad && <View style={styles.dialogDock}>{pad}</View>}
            </Animated.View>
          </KeyboardAvoidingView>
        </View>
      </AmountPadHostProvider>
    );
  }

  // Bottom sheet with a pinned footer: fixed header, scrolling
  // content, action bar pinned to the bottom above the nav bar.
  if (framed) {
    return (
      <AmountPadHostProvider value={host}>
        <View style={styles.flex}>
          <AnimatedPressable
            style={[styles.backdrop, backdropFade]}
            disabled={!dismissible}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
          />
          <KeyboardAvoidingView
            behavior="padding"
            enabled={keyboardUp}
            keyboardVerticalOffset={keyboardOffset}
            style={[styles.flex, styles.alignBottom, { paddingTop: insets.top + 8 }]}
            pointerEvents="box-none"
          >
            <Animated.View
              testID="sheet-surface"
              {...swipe.panHandlers}
              onLayout={(event) => {
                swipe.onLayout(event);
                if (sharesHeight && visible) flow.measure(event.nativeEvent.layout.height);
              }}
              style={[
                styles.framedSheet,
                sheetWidth,
                { maxHeight },
                !keyboardUp && !pad && flowFrame,
                ledgerStyle && styles.ledgerSurface,
                rise,
              ]}
            >
              <SheetWash />
              <View
                style={[styles.framedPad, ledgerStyle && styles.ledgerPad]}
                onLayout={
                  sharesHeight ? (event) => setBand('header', event.nativeEvent.layout.height) : undefined
                }
              >
                {isSheet && !backLabel && dismissible && <View pointerEvents="none" style={styles.grabber} />}
                {header}
              </View>
              <KeyboardAwareScrollView
                {...scrollTracking}
                onScroll={(e) => {
                  scrollTracking.onScroll(e);
                  swipe.onScroll(e);
                }}
                onContentSizeChange={
                  sharesHeight ? (_, contentHeight) => setBand('content', contentHeight) : undefined
                }
                style={[styles.framedBody, sharesHeight && styles.flowBody]}
                contentContainerStyle={styles.framedSheetContent}
                bottomOffset={footer === undefined ? 24 : bands.footer + 16}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                {children}
              </KeyboardAwareScrollView>
              {footer !== undefined ? (
                <View
                  onLayout={(event) => setBand('footer', event.nativeEvent.layout.height)}
                  style={[
                    styles.framedSheetFooter,
                    ledgerStyle && styles.ledgerFooter,
                    { paddingBottom: pad ? 10 : 12 + (keyboardUp ? 0 : insets.bottom) },
                  ]}
                >
                  {footer}
                </View>
              ) : pad ? null : (
                <View style={{ height: keyboardUp ? 0 : insets.bottom }} />
              )}
              {pad && (
                <View
                  style={[
                    styles.sheetDock,
                    ledgerStyle && styles.ledgerSurface,
                    { paddingBottom: 12 + insets.bottom },
                  ]}
                >
                  {pad}
                </View>
              )}
            </Animated.View>
          </KeyboardAvoidingView>
        </View>
      </AmountPadHostProvider>
    );
  }

  const body = (
    <Animated.View
      {...(isSheet && !swipeFromHeader ? swipe.panHandlers : {})}
      onLayout={isSheet ? swipe.onLayout : undefined}
      style={[
        isSheet ? [styles.sheet, sheetWidth] : [styles.dialog, dialogWidth],
        ledgerStyle && styles.ledgerSurface,
        ledgerStyle && isSheet && styles.ledgerPad,
        stripView && styles.dialogStriped,
        { paddingBottom: isSheet ? 24 + insets.bottom : 20 },
        rise,
      ]}
    >
      <SheetWash />
      {isSheet && !backLabel && dismissible && <View pointerEvents="none" style={styles.grabber} />}
      {stripView}
      {swipeFromHeader && isSheet ? <View {...swipe.panHandlers}>{header}</View> : header}
      {children}
      {pad && <View style={styles.inlineDock}>{pad}</View>}
    </Animated.View>
  );

  return (
    <AmountPadHostProvider value={host}>
      <View style={styles.flex}>
        {/* The backdrop is its own sibling rather than a parent of the sheet:
          a parent Pressable would swallow every tap inside the sheet too. */}
        <AnimatedPressable
          style={[styles.backdrop, backdropFade]}
          disabled={!dismissible}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        <View
          style={[
            styles.flex,
            isSheet ? styles.alignBottom : styles.alignCenter,
            isSheet
              ? { paddingTop: insets.top + 8 }
              : { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12, paddingHorizontal: 24 },
          ]}
          pointerEvents="box-none"
        >
          {body}
        </View>
      </View>
    </AmountPadHostProvider>
  );
}

/*
 * The sheet surface is a plain View on purpose. A Modal is its own Android window, and its content is laid out
 * once at one size and again when the window reports its real one; a Reanimated entering animation on the surface
 * (the 16 pt rise that was here) can keep the first frame, which left a sheet standing about a status bar plus a
 * navigation bar above the bottom of the screen. The Modal's own fade brings backdrop and sheet in together.
 * src/__tests__/sheetSurface.test.ts keeps layout animations off it.
 */
const SHEET_SHADOW = themedValue(() => ({
  shadowColor: theme.colors.ink,
  shadowOffset: { width: 0, height: -6 },
  shadowOpacity: 0.08,
  shadowRadius: 22,
  elevation: 8,
}));

const styles = themedStyles(() =>
  StyleSheet.create({
    flex: { flex: 1 },
    backdrop: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: theme.colors.scrim,
    },
    alignBottom: { justifyContent: 'flex-end' },
    alignCenter: { justifyContent: 'center' },

    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginBottom: 8,
      minHeight: 44,
    },
    headerText: { flex: 1, minWidth: 0 },
    ledgerHeader: { gap: 8, marginBottom: 8, minHeight: 44 },
    ledgerTitle: { fontFamily: theme.font.bodyBold, fontSize: 19 },
    ledgerSubtitle: { color: theme.colors.home.secondaryText, marginTop: 2 },
    ledgerSurface: { backgroundColor: theme.colors.home.background },
    ledgerPad: { paddingTop: 12 },
    ledgerFooter: { backgroundColor: theme.colors.home.background, borderColor: theme.colors.home.edge },
    ledgerClose: { backgroundColor: theme.colors.home.control, borderColor: theme.colors.home.edge },
    title: { fontFamily: theme.font.bodyBold, fontSize: 18, color: theme.colors.textPrimary },
    subtitle: {
      fontFamily: theme.font.body,
      fontSize: 12,
      lineHeight: 18,
      color: theme.colors.textSecondary,
      marginTop: 4,
    },

    // --- pinned-footer layouts ---
    framedPad: { paddingHorizontal: 20, paddingTop: 16 },
    // The small bar at the top of a sheet that says it can be dragged down.
    grabber: {
      position: 'absolute',
      top: 8,
      alignSelf: 'center',
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.colors.borderSoft,
    },
    framedBody: { flexGrow: 0, flexShrink: 1 },
    flowBody: { flexGrow: 1 },
    framedSheet: {
      backgroundColor: theme.colors.surface,
      overflow: 'hidden',
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      flexShrink: 1,
      ...SHEET_SHADOW,
    },
    framedSheetContent: { paddingHorizontal: 20, paddingBottom: 20 },
    framedSheetFooter: {
      paddingHorizontal: 20,
      paddingTop: 12,
      backgroundColor: theme.colors.surfaceAlt,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.divider,
    },
    framedDialogContent: { paddingHorizontal: 20, paddingBottom: 8 },
    sheetDock: { paddingHorizontal: 16, paddingTop: 2, backgroundColor: theme.colors.surface },
    dialogDock: { paddingHorizontal: 16, paddingBottom: 14, backgroundColor: theme.colors.surface },
    inlineDock: { marginTop: 12 },
    framedDialogFooter: {
      paddingHorizontal: 20,
      paddingTop: 12,
      backgroundColor: theme.colors.surface,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.divider,
    },
    disabled: { opacity: theme.opacity.disabled },

    sheet: {
      backgroundColor: theme.colors.surface,
      overflow: 'hidden',
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      paddingHorizontal: 20,
      paddingTop: 16,
      ...SHEET_SHADOW,
    },
    dialog: {
      backgroundColor: theme.colors.surface,
      borderRadius: 28,
      padding: 20,
      shadowColor: theme.colors.ink,
      shadowOffset: { width: 0, height: 16 },
      shadowOpacity: 0.2,
      shadowRadius: 34,
      elevation: 16,
    },
    dialogFramed: {
      paddingTop: 0,
      paddingHorizontal: 0,
      paddingBottom: 0,
      overflow: 'hidden',
      alignSelf: 'stretch',
    },
    strip: { position: 'absolute', top: 0, left: 0, right: 0, height: 4 },
    // The strip is clipped to the dialog's corners; the space under it keeps the title off it.
    dialogStriped: { overflow: 'hidden', paddingTop: 22 },
    closeBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: theme.colors.home.control,
      borderWidth: 0,
      alignItems: 'center',
      justifyContent: 'center',
    },
  })
);
