import { forwardRef, useImperativeHandle, useRef } from 'react';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import { PICTURE_SCALE, PICTURE_WIDTH, type Picture } from '@/lib/familySheetImage';

export interface FamilyPictureHandle {
  /** The picture as PNG bytes, 1080 wide whatever the size on screen. */
  toPng: () => Promise<Uint8Array>;
}

/** One page of the family sheet, drawn `width` wide: what is on screen is what gets sent. */
export const FamilyPicture = forwardRef<FamilyPictureHandle, { picture: Picture; width: number }>(
  function FamilyPicture({ picture, width }, ref) {
    const svg = useRef<Svg>(null);
    const { height, items } = picture;
    useImperativeHandle(
      ref,
      () => ({
        toPng: () =>
          new Promise((resolve, reject) => {
            if (!svg.current) return reject(new Error('The picture isn’t ready yet.'));
            svg.current.toDataURL(
              (base64) => resolve(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))),
              { width: PICTURE_WIDTH * PICTURE_SCALE, height: Math.round(height * PICTURE_SCALE) }
            );
          }),
      }),
      [height]
    );
    return (
      <Svg
        ref={svg}
        width={width}
        height={(width * height) / PICTURE_WIDTH}
        viewBox={`0 0 ${PICTURE_WIDTH} ${height}`}
      >
        {items.map((item, i) =>
          item.type === 'rect' ? (
            <Rect
              key={i}
              x={item.x}
              y={item.y}
              width={item.w}
              height={item.h}
              rx={item.r}
              fill={item.fill}
              stroke={item.stroke}
              strokeWidth={item.stroke ? 0.7 : 0}
            />
          ) : (
            <SvgText
              key={i}
              x={item.x}
              y={item.y}
              fontSize={item.size}
              fontFamily={item.font}
              fontWeight={item.weight}
              fill={item.fill}
              textAnchor={item.anchor ?? 'start'}
            >
              {item.text}
            </SvgText>
          )
        )}
      </Svg>
    );
  }
);
