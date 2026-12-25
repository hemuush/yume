import { Image } from 'react-native';

interface Props {
  size?: number;
}

/**
 * The Yume mark: the ring-and-dot asset shared with the app icon and Suu (assets/yume-mark.png, cropped
 * tight).
 */
export function YumeLogo({ size = 28 }: Props) {
  return (
    <Image
      source={require('../../assets/yume-mark.png')}
      style={{ width: size, height: size }}
      resizeMode="contain"
    />
  );
}
