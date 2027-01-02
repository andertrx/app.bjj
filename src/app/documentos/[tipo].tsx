import { useLocalSearchParams } from 'expo-router';

import { useTermos } from '@/telas/Aceite';
import { Consulta } from '@/ui/Consulta';
import { Mensagem } from '@/ui/Estados';
import { Search } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';
import { Texto } from '@/ui/Texto';
import { TextoLegal } from '@/telas/TextoLegal';

/** Documentos abertos a qualquer pessoa, como as lojas exigem: /documentos/uso e /documentos/privacidade. */
export default function Documento() {
  const { tipo } = useLocalSearchParams<{ tipo: string }>();
  const termos = useTermos();
  const termo = termos.data?.find((t) => t.tipo === tipo);
  return (
    <Pagina titulo={termo?.titulo ?? 'Documento'} voltarPara="/inicio">
      <Consulta consulta={termos}>
        {() => (termo ? (
          <>
            <TextoLegal texto={termo.texto} />
            <Texto variante="legenda" cor="textoSuave">
              Versão {termo.versao}, publicada em {new Date(termo.publicado_em).toLocaleDateString('pt-BR')}.
            </Texto>
          </>
        ) : <Mensagem icone={Search} titulo="Documento não encontrado" texto="Confira o endereço." />)}
      </Consulta>
    </Pagina>
  );
}
