/** Runs the real router: a link to a screen that does not exist lands on Home, once, whether Yume was open or not. */
import { Text } from 'react-native';
import { Stack, Tabs, router } from 'expo-router';
import { act, renderRouter, screen } from 'expo-router/testing-library';
import NotFound from '../../app/+not-found';

const page = (name: string) =>
  function Page() {
    return <Text testID={`page-${name}`}>{name}</Text>;
  };
const routes = {
  _layout: {
    unstable_settings: { anchor: '(tabs)' },
    default: () => <Stack screenOptions={{ headerShown: false }} />,
  },
  '(tabs)/_layout': () => (
    <Tabs screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="you" />
    </Tabs>
  ),
  '(tabs)/index': page('home'),
  '(tabs)/transactions': page('activity'),
  loans: page('loans'),
  '+not-found': NotFound,
};

type State = { routes: { name: string; state?: State }[] };
const stackNames = (view: { getRouterState: () => unknown }) =>
  (view.getRouterState() as State).routes.at(-1)?.state?.routes.map((r) => r.name);

it('opens Home when the app starts from a link to no screen', async () => {
  const view = await renderRouter(routes, { initialUrl: '/no-such-screen' });
  await act(async () => {});
  expect(view.getPathname()).toBe('/');
  expect(screen.getByTestId('page-home')).toBeTruthy();
  expect(stackNames(view)).toEqual(['(tabs)']);
});

it.each(['/', '/transactions', '/loans'])(
  'opens Home from %s without stacking a second copy of the tabs',
  async (from) => {
    const view = await renderRouter(routes, { initialUrl: from });
    await act(async () => router.navigate('/category/deeper/no-such-screen' as never));
    await act(async () => {});
    expect(view.getPathname()).toBe('/');
    expect(stackNames(view)).toEqual(['(tabs)']);
  }
);
