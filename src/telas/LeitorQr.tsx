import { Mensagem } from '@/ui/Estados';
import { Camera } from '@/ui/icones';

/** No navegador, quem lê o código é a câmera do próprio celular. */
export function LeitorQr(_: { aoLer: (codigo: string) => void }) {
  return <Mensagem icone={Camera} titulo="Use a câmera do celular" texto="Abra a câmera, aponte para o QR da aula e toque no link que aparecer." />;
}
