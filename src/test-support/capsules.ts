import { StyleSheet } from 'react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import { Capsule } from '@/components/Capsule';

/** What each bar of a chart under `root` shows: how many dp of its capsule are filled, out of how many, and in what colour. */
export function capsules(root: ReactTestInstance): { filled: number; height: number; colour: string }[] {
  return root.findAllByType(Capsule).map((capsule) => {
    const fill = capsule
      .findAll((n) => typeof n.type === 'string')
      .map((n) => StyleSheet.flatten(n.props.style))
      .find((style) => style?.transform)!;
    return {
      filled: fill.height - fill.transform[0].translateY,
      height: fill.height,
      colour: fill.backgroundColor,
    };
  });
}
