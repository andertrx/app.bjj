import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef } from 'react';
import { Linking, View } from 'react-native';

import { lerCodigo } from '@/dados/presenca';
import { raio } from '@/tema/tokens';
import { CarregandoLista, Mensagem } from '@/ui/Estados';
import { Camera } from '@/ui/icones';

export function LeitorQr({ aoLer }: { aoLer: (codigo: string) => void }) {
  const [permissao, pedir] = useCameraPermissions();
  const lido = useRef(false);
  if (!permissao) return <CarregandoLista linhas={1} />;
  if (!permissao.granted)
    return (
      <Mensagem
        icone={Camera}
        titulo="Precisamos da câmera"
        texto="Ela serve só para ler o QR da aula. Nenhuma foto é guardada."
        acao={permissao.canAskAgain ? { titulo: 'Permitir câmera', aoTocar: () => void pedir() } : { titulo: 'Abrir ajustes do celular', aoTocar: () => void Linking.openSettings() }}
      />
    );
  return (
    <View aria-label="Câmera para ler o QR da aula" style={{ aspectRatio: 1, borderRadius: raio.lg, overflow: 'hidden' }}>
      <CameraView
        style={{ flex: 1 }}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={({ data }) => {
          const codigo = lerCodigo(data);
          if (!codigo || lido.current) return;
          lido.current = true;
          aoLer(codigo);
        }}
      />
    </View>
  );
}
