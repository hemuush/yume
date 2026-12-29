import { theme } from '@/constants/theme';
import { toLocalIsoDate } from '@/lib/date';
import { nextLocalBackupLabel } from '@/lib/localBackup';
import type { BackupFrequency, BackupOutcome } from '@/db/settings';
import type { McIconName } from '@/components/iconName';

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** The year is said only when it is not this one. */
const yearPart = (date: Date, now: Date): Intl.DateTimeFormatOptions =>
  date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' };

/** One date format for the whole screen: "3 Oct, 2:05 pm", with the year for a backup from another one. */
export function formatWhen(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  return date.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    ...yearPart(date, now),
    hour: 'numeric',
    minute: '2-digit',
  });
}

type StatusView = {
  icon: McIconName;
  /** The dot beside the title in the closed-up header. */
  tint: string;
  /** The shield's colour: backed up, failed, or waiting on a folder or a first backup. */
  tone: 'ok' | 'failed' | 'waiting';
  title: string;
  lines: string[];
  failed: boolean;
  /** Backed up: when, and what is next, apart, for the card that shows the size as its own figure. */
  when?: string;
  next?: string | null;
};

/** What the status card says: whether you are backed up, when, and what is next. */
export function backupStatus({
  folder,
  lastAt,
  outcome,
  frequency,
  now,
  existingOnly = false,
}: {
  folder: string | null;
  lastAt: string | null;
  outcome: BackupOutcome | null;
  frequency: BackupFrequency;
  now: Date;
  existingOnly?: boolean;
}): StatusView {
  if (!folder) {
    return {
      icon: 'folder-outline',
      tint: theme.colors.slice.due,
      tone: 'waiting',
      title: 'No backup folder yet',
      lines: ['Pick a folder once. Yume writes a backup there on its own.'],
      failed: false,
    };
  }
  if (existingOnly) {
    return {
      icon: 'folder-outline',
      tint: theme.colors.slice.due,
      tone: 'waiting',
      title: 'Existing backup found',
      lines: [
        lastAt ? `Latest in folder: ${formatWhen(lastAt, now)}` : 'Backup date unknown',
        'Review the latest restore point, or Back up now to keep your current app data.',
      ],
      failed: false,
    };
  }
  if (outcome && !outcome.ok) {
    return {
      icon: 'alert-circle-outline',
      tint: theme.colors.expense,
      tone: 'failed',
      title: 'Last backup failed',
      lines: [outcome.error || 'Couldn’t write to the folder. Check that it still exists.'],
      failed: true,
    };
  }
  if (!lastAt) {
    return {
      icon: 'clock-outline',
      tint: theme.colors.slice.due,
      tone: 'waiting',
      title: 'Not backed up yet',
      lines: ['Tap Back up now to write the first one.'],
      failed: false,
    };
  }
  const today = toLocalIsoDate(new Date(lastAt)) === toLocalIsoDate(now);
  const size = outcome?.ok && outcome.sizeBytes ? ` · ${formatBytes(outcome.sizeBytes)}` : '';
  const next = nextLocalBackupLabel(lastAt, frequency, now);
  return {
    icon: 'shield-check-outline',
    tint: theme.colors.slice.saved,
    tone: 'ok',
    title: today
      ? 'Backed up today'
      : `Backed up ${new Date(lastAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...yearPart(new Date(lastAt), now) })}`,
    lines: [`${formatWhen(lastAt, now)}${size}`, ...(next ? [next] : [])],
    failed: false,
    when: formatWhen(lastAt, now),
    next,
  };
}

/**
 * The line on copies kept outside this phone. The backup folder is on the phone, so a backup there alone does not survive
 * losing it. Null when there is nothing backed up at all: the card already asks for that.
 */
export function elsewhereLine(at: string | null, backedUp: boolean, now: Date): string | null {
  if (at) return `Copy outside this phone: ${formatWhen(at, now)}`;
  return backedUp ? 'Only on this phone. Save a backup file to keep one elsewhere too.' : null;
}
