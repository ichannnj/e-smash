import { useMemo } from "react";
import Svg, { Rect } from "react-native-svg";
import { generateQrMatrix } from "../../lib/shareCard/qrMatrix";

interface QrCodeSvgProps {
  value: string;
  size: number;
  backgroundColor: string;
  foregroundColor: string;
  quietZone?: number;
}

export function QrCodeSvg({
  value,
  size,
  backgroundColor,
  foregroundColor,
  quietZone = 8,
}: QrCodeSvgProps) {
  const matrix = useMemo(() => generateQrMatrix(value), [value]);
  const available = Math.max(1, size - quietZone * 2);
  const cell = available / matrix.size;

  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      accessibilityLabel="ESmash QR code"
    >
      <Rect x={0} y={0} width={size} height={size} rx={14} fill={backgroundColor} />
      {matrix.modules.map((row, rowIdx) =>
        row.map((filled, colIdx) =>
          filled ? (
            <Rect
              key={`${rowIdx}-${colIdx}`}
              x={quietZone + colIdx * cell}
              y={quietZone + rowIdx * cell}
              width={Math.ceil(cell * 100) / 100}
              height={Math.ceil(cell * 100) / 100}
              fill={foregroundColor}
            />
          ) : null,
        ),
      )}
    </Svg>
  );
}
