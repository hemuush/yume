import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, View, ScrollView, StyleSheet } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { YumeLogo } from './YumeLogo';
import { FormError } from './FormError';
import { PrimaryButton } from './PrimaryButton';
import { SoftLight } from './SoftLight';
import { FIGURE_SUB } from '@/constants/textStyles';
import { theme } from '@/constants/theme';
import { useSchemeVersion } from '@/theme/SchemeBoundary';
import { authenticate, isDeviceSecured } from '@/lib/appLock';
import { useAppLock } from '@/lib/AppLockContext';
import { themedStyles } from '@/theme/themedStyles';

/**
 * Yume's app-level lock gate (never a password of its own, see `tryUnlock`). The logo and
 * why on the soft light, the button at the foot, and one automatic device-authentication prompt per lock visit.
 */
export function LockScreen({ onUnlocked }: { onUnlocked: () => void }) {
  useSchemeVersion();
  const insets = useSafeAreaInsets();
  const { setLockEnabled } = useAppLock();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // Recovery is offered only after an explicit check confirms no device lock method.
  const [deviceUnsecured, setDeviceUnsecured] = useState(false);
  const mounted = useRef(true);
  const running = useRef(false);
  const automaticAttempted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const tryUnlock = useCallback(async () => {
    if (running.current) return;
    automaticAttempted.current = true;
    running.current = true;
    setBusy(true);
    setFailed(false);
    try {
      const ok = await authenticate();
      if (!mounted.current) return;
      if (ok) {
        onUnlocked();
      } else {
        const secured = await isDeviceSecured();
        if (!mounted.current) return;
        setFailed(true);
        setDeviceUnsecured(!secured);
      }
    } catch {
      // Only an explicit absence of device security permits the recovery action.
      // A native API failure is unknown, not evidence that authentication can be bypassed.
      if (!mounted.current) return;
      setFailed(true);
      const secured = await isDeviceSecured().catch(() => null);
      if (mounted.current) setDeviceUnsecured(secured === false);
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
    }
  }, [onUnlocked]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      if (automaticAttempted.current || timer) return;
      timer = setTimeout(() => {
        timer = undefined;
        if (
          !mounted.current ||
          AppState.currentState === 'background' ||
          AppState.currentState === 'inactive'
        )
          return;
        automaticAttempted.current = true;
        void tryUnlock();
      }, 250);
    };
    if (AppState.currentState !== 'background' && AppState.currentState !== 'inactive') schedule();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') schedule();
    });
    return () => {
      if (timer) clearTimeout(timer);
      subscription.remove();
    };
  }, [tryUnlock]);

  const turnOffLock = () => {
    setLockEnabled(false);
    onUnlocked();
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.middle}>
        <SoftLight />
        <YumeLogo size={48} />
        <Text style={styles.wordmark}>Yume</Text>
        <Text style={styles.title} accessibilityRole="header">
          Yume is locked
        </Text>
        <Text style={styles.subtitle}>Use your fingerprint, face or screen lock.</Text>
        <FormError
          message={
            deviceUnsecured
              ? 'Your phone no longer has a screen lock. Set one up in its settings, or turn off the app lock.'
              : failed
                ? 'That didn’t work. Try again.'
                : null
          }
          style={styles.failedText}
        />
      </View>
      <View style={styles.actions}>
        <PrimaryButton title="Unlock" loading={busy} onPress={tryUnlock} />
        {deviceUnsecured && (
          <PrimaryButton
            title="Turn off app lock"
            variant="secondary"
            onPress={turnOffLock}
            disabled={busy}
          />
        )}
      </View>
    </ScrollView>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    content: { flexGrow: 1, paddingHorizontal: theme.space.xxl },
    middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 24 },
    wordmark: {
      fontFamily: theme.font.bodyMedium,
      fontSize: 22,
      lineHeight: 28,
      marginTop: 28,
      color: theme.colors.textPrimary,
    },
    title: {
      fontFamily: theme.font.body,
      fontSize: 28,
      lineHeight: 34,
      letterSpacing: -0.6,
      marginTop: 28,
      textAlign: 'center',
      color: theme.colors.textPrimary,
    },
    subtitle: { ...FIGURE_SUB, marginTop: 6 },
    failedText: { lineHeight: 19, marginTop: 24, textAlign: 'center' },
    actions: { width: '100%', maxWidth: 420, alignSelf: 'center', gap: 12 },
  })
);
