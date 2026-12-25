import Svg, { Circle, Line, Path, Polygon } from "react-native-svg";

export function PlayerAvatar({ size = 56 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 56 56" fill="none">
      <Circle cx="28" cy="28" r="28" fill="#1E3A4C" />
      <Circle cx="28" cy="28" r="27" stroke="#1FD18B" strokeOpacity={0.25} strokeWidth="1.5" />
      {/* Shoulders */}
      <Path d="M11 50C12.8 40.5 19.6 36 28 36C36.4 36 43.2 40.5 45 50" fill="#243B53" />
      {/* Hair back */}
      <Path d="M19 22C19 15.5 23 11.5 28 11.5C33 11.5 37 15.5 37 22V28H19V22Z" fill="#1F2937" />
      {/* Face */}
      <Circle cx="28" cy="24" r="8.5" fill="#D99B78" />
      {/* Hair front */}
      <Path
        d="M19.5 22.5C20.5 16.5 24 14 28.5 14C32.5 14 35.5 16.5 36.5 21.5C34 19 31 18.5 28 19.5C25 20.5 21.5 20.5 19.5 22.5Z"
        fill="#1F2937"
      />
    </Svg>
  );
}

export function ShuttlecockLogo({
  size = 44,
  primaryColor = "#A3E635",
  bandColor = "#84CC16",
}: {
  size?: number;
  primaryColor?: string;
  bandColor?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      {/* Cork head (top-right) */}
      <Path
        d="M31.5 9.5C34.2 6.8 38.5 6.8 41.2 9.5C43.9 12.2 43.9 16.5 41.2 19.2L37.5 22.9L27.8 13.2L31.5 9.5Z"
        fill={primaryColor}
      />
      {/* Collar band */}
      <Path d="M26.2 14.8L35.9 24.5L34.2 26.2L24.5 16.5L26.2 14.8Z" fill={bandColor} />
      {/* Upper feather blade */}
      <Polygon points="23.5,17.5 27.2,21.2 13.5,31.0 10.2,27.0" fill={primaryColor} />
      {/* Middle feather blade */}
      <Polygon points="28.0,22.0 31.5,25.5 21.0,39.5 16.5,35.0" fill={primaryColor} />
      {/* Lower feather blade */}
      <Polygon points="32.2,26.2 35.0,29.0 27.5,43.0 23.0,40.5" fill={primaryColor} />
    </Svg>
  );
}

export function CourtWireframe({
  stroke = "#1B4D3E",
  accentStroke = "#13382D",
}: {
  stroke?: string;
  accentStroke?: string;
} = {}) {
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox="0 0 360 220"
      preserveAspectRatio="xMaxYMid slice"
      fill="none"
    >
      {/* Perspective court outer boundary (right side of hero) */}
      <Polygon points="222,12 316,12 356,214 176,214" stroke={stroke} strokeWidth="1.5" />
      {/* Left & right doubles sidelines */}
      <Line x1="234" y1="12" x2="196" y2="214" stroke={stroke} strokeWidth="1.2" />
      <Line x1="304" y1="12" x2="336" y2="214" stroke={stroke} strokeWidth="1.2" />

      {/* Back doubles long service line */}
      <Line x1="217" y1="34" x2="320" y2="34" stroke={stroke} strokeWidth="1.2" />
      {/* Top short service line */}
      <Line x1="208" y1="78" x2="329" y2="78" stroke={stroke} strokeWidth="1.2" />

      {/* Center net line (dashed) */}
      <Line
        x1="200"
        y1="114"
        x2="337"
        y2="114"
        stroke={stroke}
        strokeWidth="1.5"
        strokeDasharray="4 4"
      />

      {/* Bottom short service line */}
      <Line x1="191" y1="152" x2="345" y2="152" stroke={stroke} strokeWidth="1.2" />
      {/* Bottom doubles long service line */}
      <Line x1="181" y1="192" x2="352" y2="192" stroke={stroke} strokeWidth="1.2" />

      {/* Center service lines (top & bottom halves) */}
      <Line x1="269" y1="12" x2="269" y2="78" stroke={stroke} strokeWidth="1.2" />
      <Line x1="268" y1="152" x2="266" y2="214" stroke={stroke} strokeWidth="1.2" />

      {/* Subtle horizontal court-floor accent lines along bottom */}
      <Line x1="20" y1="196" x2="356" y2="196" stroke={accentStroke} strokeWidth="1" />
      <Line x1="20" y1="202" x2="356" y2="202" stroke={accentStroke} strokeWidth="1" />
      <Line x1="20" y1="208" x2="356" y2="208" stroke={accentStroke} strokeWidth="1" />
    </Svg>
  );
}

export function GoogleLogo({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <Path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <Path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <Path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </Svg>
  );
}
