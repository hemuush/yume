import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { BUILT_IN_ICON_UPGRADES, DEFAULT_CATEGORIES } from './categories';

const glyphs = MaterialCommunityIcons.glyphMap as Record<string, number>;

describe('built-in category icons', () => {
  it('draws every default and upgraded icon from the icon font', () => {
    for (const c of DEFAULT_CATEGORIES) expect(glyphs[c.icon]).toBeDefined();
    for (const u of BUILT_IN_ICON_UPGRADES) expect(glyphs[u.to]).toBeDefined();
  });

  it('seeds fresh installs with the upgraded icon, and never upgrades to the icon a category already has', () => {
    for (const u of BUILT_IN_ICON_UPGRADES) {
      const seeded = DEFAULT_CATEGORIES.find((c) => c.name === u.name && c.kind === u.kind);
      if (seeded) expect(seeded.icon).toBe(u.to);
      expect(u.from).not.toBe(u.to);
    }
  });
});
