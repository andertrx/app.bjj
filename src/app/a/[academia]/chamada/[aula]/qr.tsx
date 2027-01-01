import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { codigoAgora, useCodigos, type Codigos } from '@/dados/presenca';
import { useAula } from '@/dados/turmas';
import { site } from '@/telas/Compartilhar';
import { espaco } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Mensagem, SemPermissao } from '@/ui/Estados';
import { ClipboardList, Clock, WifiOff } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';
import { QrCode } from '@/ui/QrCode';
import { Texto } from '@/ui/Texto';

const fechado: Record<Exclude<Codigos['situacao'], 'aberto' | 'cedo'>, string> = { encerrada: 'A chamada desta aula já foi encerrada.', terminou: 'Esta aula já terminou.', cancelada: 'Esta aula foi cancelada.' };

function Codigo({ c, atualizar }: { c: Codigos & { recebido: number }; atualizar: () => void }) {
  const { width, height } = useWindowDimensions();
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (c.situacao !== 'aberto') return <Mensagem icone={Clock} titulo="Check-in fechado" texto={c.situacao === 'cedo' ? `O check-in abre às ${c.abre}.` : fechado[c.situacao]} />;
  const codigo = codigoAgora(c, agora);
  if (!codigo) return <Mensagem icone={WifiOff} titulo="O código venceu" texto="É preciso internet para gerar outro. Enquanto isso, faça a chamada pela lista." acao={{ titulo: 'Tentar de novo', aoTocar: atualizar }} />;
  return (
    <>
      <QrCode texto={`${site()}/checkin/${codigo}`} rotulo="Código para fazer o check-in" tamanho={Math.max(200, Math.min(420, width - 120, height - 420))} />
      <Texto centro>Aponte a câmera do celular e toque no link.</Texto>
      <Texto variante="legenda" cor="textoSuave" centro>
        O código muda a cada 30 segundos.
      </Texto>
    </>
  );
}

/** Para deixar aberto na entrada, em um tablet ou no celular do professor. */
export default function TelaQr() {
  const router = useRouter();
  const { academia } = useAcademia();
  const { aula: id } = useLocalSearchParams<{ aula: string }>();
  const aula = useAula(id);
  const codigos = useCodigos(id);
  const chamada = `/a/${academia.id}/chamada/${id}`;
  const negado = (codigos.error as { code?: string } | null)?.code === '42501';
  return (
    <Pagina estreita titulo={aula.data ? `${aula.data.turma}, ${aula.data.hora}` : 'QR da aula'} texto="Check-in da aula" voltarPara={chamada}>
      {negado ? (
        <SemPermissao voltar={() => router.replace(`/a/${academia.id}` as Href)} />
      ) : (
        <>
          <Cartao>
            <View style={{ gap: espaco.sm }}>
              <Consulta consulta={codigos} linhas={2}>
                {(c) => <Codigo c={c} atualizar={() => void codigos.refetch()} />}
              </Consulta>
            </View>
          </Cartao>
          <Botao titulo="Ir para a chamada" icone={ClipboardList} variante="secundario" largo aoTocar={() => router.replace(chamada as Href)} />
        </>
      )}
    </Pagina>
  );
}
