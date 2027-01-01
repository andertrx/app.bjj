import { Linking, Platform, Share } from 'react-native';

import { Botao } from '@/ui/Botao';
import { Copy, MessageCircle, Share2 } from '@/ui/icones';
import { useAviso } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

/** Endereço do app na web, para montar links. */
export const site = () => (Platform.OS === 'web' ? window.location.origin : (process.env.EXPO_PUBLIC_SITE_URL ?? ''));

/** Mostra um link e os jeitos de enviar. `texto` já inclui o link. */
export function Compartilhar({ link, texto }: { link: string; texto: string }) {
  const avisar = useAviso();
  return (
    <>
      <Texto selectable variante="rotulo">
        {link}
      </Texto>
      {Platform.OS === 'web' ? (
        <>
          <Botao
            titulo="Copiar link"
            icone={Copy}
            largo
            aoTocar={() =>
              navigator.clipboard.writeText(link).then(
                () => avisar({ texto: 'Link copiado.' }),
                () => avisar({ texto: 'Não foi possível copiar. Selecione o link e copie.', tom: 'perigo' }),
              )
            }
          />
          <Botao titulo="Abrir no WhatsApp" icone={MessageCircle} variante="secundario" largo aoTocar={() => void Linking.openURL(`https://wa.me/?text=${encodeURIComponent(texto)}`)} />
        </>
      ) : (
        <Botao titulo="Enviar link" icone={Share2} largo aoTocar={() => void Share.share({ message: texto })} />
      )}
    </>
  );
}
