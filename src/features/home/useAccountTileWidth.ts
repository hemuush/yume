import { useWindowDimensions } from 'react-native';
import { useContentWidth } from '@/components/ColumnFrame';

export const TILE_HEIGHT = 104;
export const TILE_GAP = 10;
// Keep two account names readable on phones and leave a small peek of the next tile.
const VISIBLE_TILES = 2.2;
const MIN_TILE_WIDTH = 140;
const MAX_TILE_WIDTH = 156;

export function useAccountTileWidth() {
  const { fontScale } = useWindowDimensions();
  const screenWidth = useContentWidth();
  // Bigger text needs a wider tile for a balance to stay on one line.
  const fit = (screenWidth - 16 - TILE_GAP * 2) / VISIBLE_TILES;
  const baseWidth = Math.min(MAX_TILE_WIDTH, Math.max(MIN_TILE_WIDTH, fit));
  return Math.round(baseWidth * Math.min(1.5, Math.max(1, fontScale)));
}
