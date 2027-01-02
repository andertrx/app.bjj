import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import type { Acesso } from '@/dados/acesso';
import { esquecerDestino, guardarDestino } from '@/dados/destinoPendente';
import { mensagemDoErro, semInternet } from '@/dados/erros';
import type { AbrirCheckin, EstadoCheckin } from '@/dados/presenca';
import { chamar } from '@/dados/supabase';
import { useSessao } from '@/dados/Sessao';
import { CheckinPessoa } from '@/telas/CheckinHoje';
import { Porta } from '@/telas/Porta';
import { TemaAcademia } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Botao } from '@/ui/Botao';
import { CarregandoLista, Mensagem } from '@/ui/Estados';
import { ScanLine, WifiOff } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';

function Conteudo({ codigo, acesso }: { codigo: string; acesso: Acesso }) {
  const router = useRouter();
  // O código vence em instantes; o passe recebido aqui vale alguns minutos.
  const cache = useQueryClient();
  const chave = ['abrir-checkin', codigo];
  // Aberto uma vez, não busca de novo: o código já venceu e o passe basta.
  const { data, error, refetch } = useQuery({ queryKey: chave, retry: false, enabled: (q) => q.state.data === undefined, queryFn: () => chamar<AbrirCheckin>('abrir_checkin', { p_codigo: codigo }) });
  const anotar = (pessoa: string, e: EstadoCheckin) => cache.setQueryData<AbrirCheckin>(chave, (d) => d && { ...d, pessoas: d.pessoas.map((p) => (p.id === pessoa ? { ...p, ...e } : p)) });
  useEffect(() => void esquecerDestino(), []);
  const academia = acesso.academias.find((a) => a.id === data?.academia);
  const inicio = () => router.replace((data ? `/a/${data.academia}` : '/inicio') as Href);
  if (!data && error)
    return semInternet(error) ? (
      <Mensagem icone={WifiOff} titulo="Sem internet" texto="Conecte o celular para fazer o check-in ou fale com o professor." acao={{ titulo: 'Tentar de novo', aoTocar: () => void refetch() }} />
    ) : (
      <Mensagem icone={ScanLine} titulo="Não deu para abrir o check-in" texto={mensagemDoErro(error)} acao={{ titulo: 'Ir para o início', aoTocar: inicio }} />
    );
  if (!data) return <CarregandoLista linhas={1} />;
  return (
    <TemaAcademia cor={academia?.cor ?? '#22b196'}>
      <View style={{ gap: espaco.sm }}>
        {data.pessoas.map((p) => (
          <CheckinPessoa key={p.id} c={p} varias={data.pessoas.length > 1} passe={data.passe} aoMudar={(e) => anotar(p.id, e)} aula={{ id: data.aula, aluno: p.id, texto: `${data.turma}, às ${data.hora}` }} />
        ))}
      </View>
      <Botao titulo="Ir para o início" variante="secundario" largo aoTocar={inicio} />
    </TemaAcademia>
  );
}

/** Aberta pela câmera do celular ou pelo leitor do app. */
export default function TelaCheckin() {
  const { codigo } = useLocalSearchParams<{ codigo: string }>();
  const { usuario, carregando } = useSessao();
  useEffect(() => {
    if (!usuario && !carregando) void guardarDestino(`/checkin/${codigo}`);
  }, [usuario, carregando, codigo]);
  if (!usuario && !carregando) return <Redirect href="/entrar" />;
  return (
    <Porta>
      {(acesso) => (
        <Pagina estreita titulo="Check-in">
          <Conteudo codigo={codigo} acesso={acesso} />
        </Pagina>
      )}
    </Porta>
  );
}
