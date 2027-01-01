import { useState } from 'react';
import { Linking, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { linkDoTocador, type Endereco } from '@/dados/videos';
import { Botao } from '@/ui/Botao';
import { Texto } from '@/ui/Texto';
import { site } from './Compartilhar';

/** O vídeo no celular. O YouTube exige saber de que site vem o pedido, por isso a página tem o nosso endereço. */
export function Quadro({ video, titulo }: { video: Endereco; titulo: string }) {
  const [falhou, setFalhou] = useState(false);
  const base = site() || 'https://localhost';
  const nosso = (url: string) => url.startsWith('about:') || url.startsWith(base);
  if (falhou)
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <Texto style={{ color: '#ffffff' }}>O vídeo não abriu. Confira a internet.</Texto>
        <Botao titulo="Tentar de novo" variante="secundario" aoTocar={() => setFalhou(false)} />
      </View>
    );
  return (
    <WebView
      accessibilityLabel={`Vídeo: ${titulo}`}
      style={{ flex: 1, backgroundColor: '#000000' }}
      source={{
        baseUrl: base,
        html: `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,iframe{margin:0;width:100%;height:100%;border:0;background:#000;overflow:hidden;display:block}</style><iframe src="${linkDoTocador(video)}" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`,
      }}
      allowsInlineMediaPlayback
      allowsFullscreenVideo
      mediaPlaybackRequiresUserAction={false}
      onError={() => setFalhou(true)}
      // Toque em link do vídeo abre fora: o app não vira navegador.
      onShouldStartLoadWithRequest={(r) => {
        if (r.isTopFrame === false || nosso(r.url)) return true;
        void Linking.openURL(r.url);
        return false;
      }}
      onOpenWindow={(e) => void Linking.openURL(e.nativeEvent.targetUrl)}
    />
  );
}
