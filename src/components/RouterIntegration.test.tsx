/**
 * Runs the real Expo Router 58 (not a mock) with Yume's hidden tab bar and discard guard. With no bar, Back is the
 * only way home from Activity, and the router changed how a blocked removal is continued, so these checks stand in
 * for tapping through the same paths on a phone.
 */
import { Pressable, Text as RNText, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { act, renderRouter } from 'expo-router/testing-library';
import { useDiscardGuard } from '@/features/add/useDiscardGuard';
import { showAlert } from '@/components/AppDialog';
import TabsLayout from '../../app/(tabs)/_layout';

jest.mock('react-native-keyboard-controller', () => ({
  useReanimatedKeyboardAnimation: () => ({ height: { get: () => 0 } }),
  useKeyboardState: () => false,
}));
jest.mock('@/theme/AccentContext', () => ({ useAccent: () => ({ accent: '#8FCBFF' }) }));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('@expo/vector-icons/Feather', () => () => null);

// expo-router/testing-library registers an empty Reanimated module when Reanimated's own mock cannot load, and
// jest caches it. Fill that module with the repo's stand-in.
Object.assign(
  jest.requireMock('react-native-reanimated'),
  require('@/test-support/reanimatedMock').createReanimatedMock()
);

const page = (name: string) =>
  function Page() {
    return <RNText testID={`page-${name}`}>{name}</RNText>;
  };

describe('Back from Activity, with the app’s own tabs layout', () => {
  const app = {
    _layout: function Root() {
      return <Stack screenOptions={{ headerShown: false }} />;
    },
    '(tabs)/_layout': TabsLayout,
    '(tabs)/index': page('home'),
    '(tabs)/transactions': page('activity'),
    profile: page('profile'),
    reports: page('reports'),
  };
  const go = async (move: () => void) => {
    await act(async () => {
      move();
    });
  };

  it.each(['/profile', '/reports'] as const)('returns to %s when opened from there', async (from) => {
    const view = await renderRouter(app, { initialUrl: '/' });
    await go(() => router.push(from));
    await go(() => router.navigate('/transactions'));
    expect(view.getPathname()).toBe('/transactions');
    await go(() => router.back());
    expect(view.getPathname()).toBe(from);
    await go(() => router.back());
    expect(view.getPathname()).toBe('/');
    expect(router.canGoBack()).toBe(false);
  });

  it('returns to Home when opened from Home', async () => {
    const view = await renderRouter(app, { initialUrl: '/' });
    await go(() => router.navigate('/transactions'));
    await go(() => router.back());
    expect(view.getPathname()).toBe('/');
    expect(router.canGoBack()).toBe(false);
  });

  it('has Home underneath when a link opens straight on Activity', async () => {
    const view = await renderRouter(app, { initialUrl: '/transactions' });
    await go(() => router.back());
    expect(view.getPathname()).toBe('/');
  });
});

describe('discard guard on the real router', () => {
  function Form() {
    const { leave } = useDiscardGuard(true);
    return (
      <View>
        <RNText testID="form">form</RNText>
        <Pressable testID="leave-now" onPress={() => leave(() => router.back())}>
          <RNText>Leave</RNText>
        </Pressable>
      </View>
    );
  }
  const stack = {
    _layout: () => <Stack screenOptions={{ headerShown: false }} />,
    index: page('start'),
    form: Form,
  };

  it('asks before the screen is left and lets Discard continue the blocked navigation', async () => {
    const alert = showAlert as jest.Mock;
    const view = await renderRouter(stack, { initialUrl: '/' });
    await act(async () => {
      router.push('/form');
    });
    expect(view.getPathname()).toBe('/form');

    await act(async () => {
      router.back();
    });
    // Still on the form, and the dialog was offered.
    expect(view.getPathname()).toBe('/form');
    expect(alert).toHaveBeenCalledTimes(1);
    const [title, , buttons] = alert.mock.calls[0];
    expect(title).toBe('Discard this entry?');

    // Keep editing does nothing.
    const keep = buttons.find((b: { text: string }) => b.text === 'Keep editing');
    await act(async () => keep.onPress?.());
    expect(view.getPathname()).toBe('/form');

    // Discard lifts the guard and the original back action goes through.
    const discard = buttons.find((b: { text: string }) => b.text === 'Discard');
    await act(async () => {
      discard.onPress();
    });
    expect(view.getPathname()).toBe('/');
  });
});
