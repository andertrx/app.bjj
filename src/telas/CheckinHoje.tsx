import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { checkinsDaVez, fazerCheckin, useMeusCheckins, type Checkin, type EstadoCheckin } from '@/dados/presenca';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { espaco } from '@/tema/tokens';
import { Botao } from '@/ui/Botao';
import { BotaoCheckin, type SituacaoCheckin } from '@/ui/BotaoCheckin';
import { Secao } from '@/ui/Pagina';
import { Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

const situacao: Record<EstadoCheckin['estado'], SituacaoCheckin> = { pode: 'disponivel', qr: 'qr', pendente: 'pendente', confirmada: 'confirmado', bloqueado: 'bloqueado' };

/** Um botão por pessoa e aula. Serve no início e depois de ler o QR. */
export function CheckinPessoa({ c, aula, varias, passe, aoPedirQr, aoMudar }: { c: EstadoCheckin & { nome: string }; aula: { id: string; aluno: string; texto: string }; varias: boolean; passe?: string; aoPedirQr?: () => void; aoMudar?: (e: EstadoCheckin) => void }) {
  const { executar, executando } = useAcao();
  const primeiro = c.nome.split(' ')[0];
  const quem = varias ? `${primeiro}. ` : '';
  const fim = c.estado === 'bloqueado' ? ` ${c.motivo}` : c.estado === 'pendente' && c.atrasado ? ' Chegada com atraso.' : '';
  return (
    <View style={{ gap: espaco.xxs }}>
      <BotaoCheckin
        situacao={executando ? 'enviando' : situacao[c.estado]}
        detalhe={`${quem}${aula.texto}.${fim}`}
        aoTocar={() => (c.estado === 'qr' ? aoPedirQr?.() : void executar(() => fazerCheckin(aula.id, aula.aluno, passe).then((e) => aoMudar?.(e))))}
      />
      {c.estado === 'pendente' && (
        <Botao titulo="Cancelar check-in" rotulo={`Cancelar check-in de ${primeiro}`} variante="discreto" desativado={executando} aoTocar={() => void executar(() => chamar('cancelar_checkin', { p_aula: aula.id, p_aluno: aula.aluno }).then(() => aoMudar?.({ estado: 'pode', motivo: null })), { sucesso: 'Check-in cancelado.' })} />
      )}
    </View>
  );
}

export function CheckinHoje() {
  const router = useRouter();
  const { academia } = useAcademia();
  const { data } = useMeusCheckins(academia.id);
  const [ajuda, setAjuda] = useState(false);
  const lista = checkinsDaVez(data ?? []);
  if (lista.length === 0) return null;
  const varias = new Set(data?.map((c) => c.aluno)).size > 1;
  return (
    <Secao titulo="Aula de hoje">
      <View style={{ gap: espaco.sm }}>
        {lista.map((c: Checkin) => (
          <CheckinPessoa key={`${c.aula}${c.aluno}`} c={c} varias={varias} aula={{ id: c.aula, aluno: c.aluno, texto: `${c.turma}, às ${c.hora}` }} aoPedirQr={() => (Platform.OS === 'web' ? setAjuda(true) : router.push(`/a/${academia.id}/ler-qr` as Href))} />
        ))}
      </View>
      <Folha aberta={ajuda} titulo="Ler o QR da aula" aoFechar={() => setAjuda(false)}>
        <Texto>Abra a câmera do celular e aponte para o QR que está na tela da academia. Toque no link que aparecer.</Texto>
        <Texto cor="textoSuave">O código muda a cada 30 segundos. Uma foto antiga não funciona.</Texto>
        <Botao titulo="Entendi" largo aoTocar={() => setAjuda(false)} />
      </Folha>
    </Secao>
  );
}
