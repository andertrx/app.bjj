import qrcode from 'qrcode-generator';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { raio } from '@/tema/tokens';

/** Sempre preto no branco, com margem: é assim que a câmera lê, no tema claro ou escuro. */
export function QrCode({ texto, rotulo, tamanho = 200 }: { texto: string; rotulo: string; tamanho?: number }) {
  const q = qrcode(0, 'M');
  q.addData(texto);
  q.make();
  const n = q.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return (
    <View role="img" aria-label={rotulo} style={{ alignSelf: 'center', padding: 16, borderRadius: raio.md, backgroundColor: '#ffffff' }}>
      <Svg width={tamanho} height={tamanho} viewBox={`0 0 ${n} ${n}`}>
        <Path d={d} fill="#000000" />
      </Svg>
    </View>
  );
}
