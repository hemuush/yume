import { NativeModules, TurboModuleRegistry } from 'react-native';
import { requestWidgetUpdate } from 'react-native-android-widget';
import { WIDGET_NAMES, renderWidgetByName } from './registry';

/**
 * Pushes fresh data to every placed Yume widget (they self-refresh every 30 min, Android's minimum); resolves once all are drawn. Called
 * once from `app/_layout.tsx` on backgrounding, not per mutation: edits happen while the app is open.
 */
export async function refreshAllWidgets(): Promise<void> {
  // Expo Go has no widget module (widgets need a real build), so there is nothing to refresh and each call would only warn.
  if (!TurboModuleRegistry.get('AndroidWidget') && !NativeModules.AndroidWidget) return;
  await Promise.all(
    WIDGET_NAMES.map(async (name) => {
      try {
        await requestWidgetUpdate({ widgetName: name, renderWidget: () => renderWidgetByName(name) });
      } catch (e) {
        console.warn(`Widget refresh failed for "${name}":`, e);
      }
    })
  );
}
