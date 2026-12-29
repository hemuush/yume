import type { WidgetTaskHandler } from 'react-native-android-widget';
import { rebuildNotificationsAfterCommit } from '@/db/afterCommit';
import { catchUpScheduledEntries } from '@/lib/scheduledCatchUp';
import { refreshAllWidgets } from './notifyWidgets';
import { isWidgetName, renderWidgetByName } from './registry';

/** One follow-up for a burst of widget updates that shared one catch-up. */
let followUp: Promise<void> | null = null;

/** Entries were just recorded: the other widgets still show the old money, and what is due has moved on. */
function afterPosting(): Promise<void> {
  followUp ??= (async () => {
    // Awaited, so Android doesn't stop the task halfway through the other widgets or the reminders.
    await Promise.all([refreshAllWidgets(), rebuildNotificationsAfterCommit()]);
  })().finally(() => {
    followUp = null;
  });
  return followUp;
}

/**
 * The one entry Android calls (add, resize, `updatePeriodMillis`, tap), headless with no React tree, hence no
 * hooks in `src/widgets/`. Clicks use built-in `OPEN_APP`/`OPEN_URI`, so there is no `WIDGET_CLICK` branch.
 * Automatic entries that have come due are recorded first, so a widget never shows money from before them.
 */
export const widgetTaskHandler: WidgetTaskHandler = async (props) => {
  const { widgetName } = props.widgetInfo;
  if (!isWidgetName(widgetName)) return;
  if (props.widgetAction === 'WIDGET_DELETED') return;

  let posted = 0;
  try {
    posted = await catchUpScheduledEntries();
  } catch (e) {
    // The widget is still drawn from what is there; the next update or opening the app tries again.
    console.warn('Recording due entries for a widget failed:', e);
  }
  try {
    const element = await renderWidgetByName(widgetName);
    props.renderWidget(element);
  } catch (e) {
    // A DB hiccup (or first cold-start migrations still running) must not crash the headless task:
    // a stale widget for one cycle beats it disappearing.
    console.warn(`Widget render failed for "${widgetName}":`, e);
  }
  if (posted > 0) await afterPosting();
};
