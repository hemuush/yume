import { redirectShare } from '@/lib/linkedPath';

export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  return redirectShare(path);
}
