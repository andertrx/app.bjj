import { CalendarX } from '@/ui/icones';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { alunos } from '@/galeria/demonstracao';
import { Pagina, Secao } from '@/galeria/Pagina';
import { espaco } from '@/tema/tokens';
import { Avatar, Cartao, Item } from '@/ui/Basicos';
import { BotaoCheckin, type SituacaoCheckin } from '@/ui/BotaoCheckin';
import { CarregandoLista, Erro, Mensagem, SemInternet, SemPermissao } from '@/ui/Estados';
import { Filtro } from '@/ui/Selecao';

const estados = ['Carregando', 'Vazio', 'Erro', 'Sem internet', 'Sem acesso', 'Pronto'] as const;
const situacoes: { s: SituacaoCheckin; detalhe: string }[] = [
  { s: 'disponivel', detalhe: 'Fundamentos, às 19h' },
  { s: 'enviando', detalhe: 'Fundamentos, às 19h' },
  { s: 'pendente', detalhe: 'Check-in feito às 18h52' },
  { s: 'confirmado', detalhe: 'Fundamentos, às 19h' },
  { s: 'bloqueado', detalhe: 'Abre às 18h30, meia hora antes da aula' },
];

export default function Estados() {
  const [estado, setEstado] = useState<(typeof estados)[number]>('Carregando');
  const pronto = () => setEstado('Pronto');

  useEffect(() => {
    if (estado !== 'Carregando') return;
    const t = setTimeout(pronto, 4000);
    return () => clearTimeout(t);
  }, [estado]);

  return (
    <Pagina titulo="Estados" texto="Toda tela do sistema passa por estas situações. Nenhuma fica em branco ou sem saída.">
      <Secao titulo="Uma lista em cada situação">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
          {estados.map((e) => (
            <Filtro key={e} titulo={e} ativo={e === estado} aoMudar={() => setEstado(e)} />
          ))}
        </View>
        {estado === 'Sem internet' && <SemInternet atualizadoEm="18h40" />}
        <Cartao semPreenchimento style={{ minHeight: 280, justifyContent: estado === 'Carregando' || estado === 'Pronto' || estado === 'Sem internet' ? 'flex-start' : 'center' }}>
          {estado === 'Carregando' && <CarregandoLista linhas={4} />}
          {estado === 'Vazio' && <Mensagem icone={CalendarX} titulo="Nenhuma aula hoje" texto="Quando houver aula na grade, ela aparece aqui." acao={{ titulo: 'Atualizar', aoTocar: () => setEstado('Carregando') }} />}
          {estado === 'Erro' && <Erro tentarDeNovo={() => setEstado('Carregando')} />}
          {estado === 'Sem acesso' && <SemPermissao voltar={pronto} />}
          {(estado === 'Pronto' || estado === 'Sem internet') &&
            alunos.slice(0, 4).map((a, i) => <Item key={a.id} titulo={a.nome} detalhe={a.frequencia} inicio={<Avatar nome={a.nome} corFaixa={a.faixa.cor} />} ultimo={i === 3} />)}
        </Cartao>
      </Secao>
      <Secao titulo="Check-in do aluno" texto="O mesmo botão em cada momento. O texto sempre explica o que está acontecendo.">
        <View style={{ gap: espaco.sm, maxWidth: 480 }}>
          {situacoes.map(({ s, detalhe }) => (
            <BotaoCheckin key={s} situacao={s} detalhe={detalhe} aoTocar={() => {}} />
          ))}
        </View>
      </Secao>
    </Pagina>
  );
}
