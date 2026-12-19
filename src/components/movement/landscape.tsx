import { memo } from 'react';
import { useColorScheme } from 'react-native';
import { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

// Static layers stay mounted while the athlete moves.
export const Landscape = memo(function Landscape({ id }: { id: string }) {
  const dark = useColorScheme() === 'dark';
  return (
    <G>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0.14" y2="1">
          <Stop offset="0" stopColor={dark ? '#12274E' : '#77B7FB'} />
          <Stop offset="0.54" stopColor={dark ? '#688BC3' : '#D0ECFF'} />
          <Stop offset="1" stopColor={dark ? '#A899AF' : '#FFF1CD'} />
        </LinearGradient>
      </Defs>
      <Rect width="360" height="210" fill={`url(#${id})`} />
      <Circle cx="279" cy="61" r="44" fill="#FFF6CE" opacity=".22" />
      <Circle cx="279" cy="61" r="33" fill="#FFF8D9" />
      <Path fill="#FFF" opacity=".72" d="M-5 60 Q29 59 42 54 Q62 45 83 55 L117 59 L75 62 H-5 M230 76 L263 73 Q290 62 306 71 L360 74 L360 77 Z" />
      <Path d="M0 92 L32 72 L53 80 L93 54 L120 73 L129 70 L177 100 L217 85 L236 90 L262 78 L275 82 L328 52 L360 70 V160 H0Z" fill="#91B9E6" />
      <Path d="M58 77 L93 54 L121 74 L102 68 L94 65 L89 69 L84 67 Z M296 70 L328 52 L360 70 L329 62 L332 67 L317 62Z" fill="#E8F4FF" />
      <Path d="M0 85 Q41 87 85 109 L122 92 L185 113 L203 110 Q240 93 258 97 L360 76 V149 H0Z" fill="#689BDA" />
      <Path d="M0 108 L51 98 Q139 136 193 122 Q282 96 360 109 V147 H0Z" fill="#4981BD" />
      <Rect y="133" width="360" height="35" fill="#ACE5F2" />
      <Path d="M0 136 H119 L58 140 H0 M179 139 H278 L225 142 H163 M225 148 H360 V145 M40 153 H138 L125 156Z" fill="#E9FBFF" />
      <Path fill="#306A94" d="M0 105 Q19 112 31 119 T69 132 L107 138 H0 M360 107 Q340 111 312 133 L258 141 H360Z" />
      <Path d="M0 160 Q90 149 199 161 Q310 166 360 146 V210 H0Z" fill="#4BABA2" />
      <Path d="M0 172 Q66 157 167 165 T360 159 V210 H0Z" fill="#89D5BB" />
      <Path fill="#CBEDC9" d="M0 187 Q140 159 360 174 V210 H0Z" />
      <Path d="M0 195 Q75 177 360 183 V210 H0Z" fill="#E6F3CF" />
      <G fill="#205A70">
        {[[-1, 150, 1.15], [19, 151, 0.75], [34, 148, 0.5], [337, 154, 0.78], [355, 151, 1.3]].map(([x, y, s]) => (
          <Path key={x} transform={`translate(${x} ${y}) scale(${s})`}
            d="M-1 0 V-12 L-15 -9 L-7 -26 L-12 -24 L-4 -41 L-8 -39 L0 -67 L8 -39 L4 -41 L12 -24 L7 -26 L15 -9 L1 -12 V0Z" />
        ))}
      </G>
      <Path d="M106 36 q5 -2 9 2 q3 -6 9 -6 M129 44 q4 -2 7 1 q2 -4 6 -4" fill="none" stroke="#4177AA" strokeWidth="1.5" strokeLinecap="round" />
      {dark && <Rect width="360" height="210" fill="#11234B" opacity={0.29} />}
      <Ellipse cx="180" cy="190" rx="131" ry="6" fill="#76BFA4" opacity=".52" />
    </G>
  );
});
