import { StyleSheet } from 'react-native';
import { applyScheme } from './scheme';
import { themedStyles, themedValue } from './themedStyles';

afterEach(() => {
  applyScheme('light');
});

describe('themedStyles', () => {
  it('runs the factory at once and not again while the mode stays the same', () => {
    const factory = jest.fn(() => StyleSheet.create({ row: { backgroundColor: '#fff' } }));
    const styles = themedStyles(factory);
    expect(factory).toHaveBeenCalledTimes(1);
    void styles.row;
    void styles.row;
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it('returns the very same style object on every read within a mode', () => {
    const styles = themedStyles(() => StyleSheet.create({ row: { flex: 1 } }));
    expect(styles.row).toBe(styles.row);
  });

  it('is made again on the first read after the mode changes, once', () => {
    let colour = 'light';
    const factory = jest.fn(() => StyleSheet.create({ row: { backgroundColor: colour } }));
    const styles = themedStyles(factory);
    expect(styles.row.backgroundColor).toBe('light');
    colour = 'dark';
    // Nothing has changed yet: the old sheet is still current until the mode changes.
    expect(styles.row.backgroundColor).toBe('light');
    applyScheme('dark');
    expect(styles.row.backgroundColor).toBe('dark');
    void styles.row;
    expect(factory).toHaveBeenCalledTimes(2);
  });

  it('gives a new object for a changed mode, so a memoized row redraws', () => {
    const styles = themedStyles(() => StyleSheet.create({ row: { flex: 1 } }));
    const light = styles.row;
    applyScheme('dark');
    expect(styles.row).not.toBe(light);
    expect(styles.row).toEqual(light);
  });

  it('behaves like a normal object: keys, spread and flatten', () => {
    const styles = themedStyles(() => StyleSheet.create({ a: { margin: 1 }, b: { padding: 2 } }));
    expect(Object.keys(styles)).toEqual(['a', 'b']);
    expect({ ...styles.a, ...styles.b }).toEqual({ margin: 1, padding: 2 });
    expect(StyleSheet.flatten([styles.a, styles.b])).toEqual({ margin: 1, padding: 2 });
  });

  it('survives being frozen, as React and react-native-web do to what they are handed', () => {
    const styles = themedStyles(() => ({ a: { margin: 1 } }));
    Object.freeze(styles);
    expect(styles.a).toEqual({ margin: 1 });
    applyScheme('dark');
    expect(styles.a).toEqual({ margin: 1 });
    expect(Object.keys(styles)).toEqual(['a']);
  });

  it('answers undefined for a name that is not in the sheet', () => {
    const styles = themedStyles(() => ({ a: { margin: 1 } })) as Record<string, unknown>;
    expect(styles.missing).toBeUndefined();
  });

  it('works for a constant too: a text style, a tone map', () => {
    let colour = 'ink-light';
    const text = themedValue(() => ({ fontSize: 12, color: colour }));
    expect(text.color).toBe('ink-light');
    colour = 'ink-dark';
    applyScheme('dark');
    expect(text.color).toBe('ink-dark');
    // A constant is not scaled: it is spread into sheets that are, so scaling it here would shrink it twice.
    expect({ ...text }).toEqual({ fontSize: 12, color: 'ink-dark' });
  });

  it('makes the app compact in one place: text and vertical spacing shrink, side gutters and touch targets do not', () => {
    const styles = themedStyles(() =>
      StyleSheet.create({
        a: {
          fontSize: 20,
          lineHeight: 28,
          paddingVertical: 12,
          paddingHorizontal: 16,
          gap: 10,
          minHeight: 44,
        },
        b: { fontSize: 10.5, marginTop: 8, minHeight: 60 },
      })
    );
    expect(styles.a).toEqual({
      fontSize: 18.5,
      lineHeight: 26,
      paddingVertical: 10,
      paddingHorizontal: 16,
      gap: 8.5,
      minHeight: 44,
    });
    // Small text stays readable; a tall row shrinks but never under a touch target.
    expect(styles.b).toEqual({ fontSize: 10.5, marginTop: 7, minHeight: 51 });
  });

  it('never changes the type of a value: arrays, nested objects and flat styles survive', () => {
    const flat = themedStyles(() => ({
      fontSize: 20,
      fontVariant: ['tabular-nums'] as 'tabular-nums'[],
      color: '#000',
    }));
    expect(Array.isArray(flat.fontVariant)).toBe(true);
    expect(flat.fontVariant).toEqual(['tabular-nums']);
    expect(flat.fontSize).toBe(18.5);
    const sheet = themedStyles(() =>
      StyleSheet.create({
        a: {
          fontVariant: ['tabular-nums'],
          transform: [{ scale: 2 }],
          shadowOffset: { width: 1, height: 2 },
        },
      })
    );
    expect(sheet.a.fontVariant).toEqual(['tabular-nums']);
    expect(Array.isArray(sheet.a.fontVariant)).toBe(true);
    expect(sheet.a.transform).toEqual([{ scale: 2 }]);
    expect(sheet.a.shadowOffset).toEqual({ width: 1, height: 2 });
  });
});
