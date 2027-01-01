import { useLocalSearchParams } from 'expo-router';

import { useTermos } from '@/telas/Aceite';
import { Consulta } from '@/ui/Consulta';
import { Mensagem } from '@/ui/Estados';
import { Search } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';
import { Texto } from '@/ui/Texto';

/** Documentos abertos a qualquer pessoa, como as lojas exigem: /documentos/uso e /documentos/privacidade. */
export default function Documento() {
  const { tipo } = useLocalSearchParams<{ tipo: string }>();
  const termos = useTermos();
  const termo = termos.data?.find((t) => t.tipo === tipo);
  return (
    <Pagina titulo={termo?.titulo ?? 'Documento'} voltarPara="/">
      <Consulta consulta={termos}>
        {() => (termo ? <Texto style={{ maxWidth: 680 }}>{termo.texto}</Texto> : <Mensagem icone={Search} titulo="Documento não encontrado" texto="Confira o endereço." />)}
      </Consulta>
    </Pagina>
  );
}
