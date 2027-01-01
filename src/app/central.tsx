import { useQuery } from '@tanstack/react-query';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import type { Situacao } from '@/dados/acesso';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { Porta } from '@/telas/Porta';
import { espaco } from '@/tema/tokens';
import { Cartao, Indicador, Item, Selo, type Tom } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { Mensagem } from '@/ui/Estados';
import { Building2 } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';
import { Confirmacao, Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

type Linha = { id: string; nome: string; cidade: string; situacao: Situacao; demonstracao: boolean; criado_em: string; unidades: number; equipe: number; alunos: number };
const selo: Record<Situacao, [string, Tom]> = { ativa: ['Ativa', 'sucesso'], suspensa: ['Suspensa', 'alerta'], encerrada: ['Encerrada', 'neutro'] };
const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function Central() {
  const academias = useQuery({ queryKey: ['central'], queryFn: () => chamar<Linha[]>('central_academias') });
  const { executar, executando } = useAcao();
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<Situacao | null>(null);
  const [id, setId] = useState<string | null>(null);
  const [visivel, setVisivel] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const aberta = academias.data?.find((a) => a.id === id);
  const mudar = (suspender: boolean) => chamar('central_mudar_situacao', { p_academia: id, p_suspender: suspender });

  return (
    <Pagina titulo="Central" texto="Todas as academias do sistema. Dados de alunos, equipe e pagamentos ficam só com cada academia." voltarPara="/">
      <Consulta consulta={academias}>
        {(lista) => {
          const quantas = (s: Situacao) => lista.filter((a) => a.situacao === s).length;
          const achadas = lista.filter((a) => (!filtro || a.situacao === filtro) && semAcento(`${a.nome} ${a.cidade}`).includes(semAcento(busca.trim())));
          return (
            <>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
                <Indicador titulo="Todas" valor={`${lista.length}`} aoTocar={() => setFiltro(null)} />
                <Indicador titulo="Ativas" valor={`${quantas('ativa')}`} aoTocar={() => setFiltro('ativa')} />
                <Indicador titulo="Suspensas" valor={`${quantas('suspensa')}`} aoTocar={() => setFiltro('suspensa')} />
                <Indicador titulo="Encerradas" valor={`${quantas('encerrada')}`} aoTocar={() => setFiltro('encerrada')} />
              </View>
              <Campo tipo="busca" rotulo="Buscar por nome ou cidade" valor={busca} aoMudar={setBusca} />
              <Texto variante="rotulo" cor="textoSuave" role="status">
                {plural(achadas.length, 'academia', 'academias')}
                {filtro ? `, filtro: ${selo[filtro][0].toLowerCase()}` : ''}
              </Texto>
              <Cartao semPreenchimento>
                {achadas.length === 0 && <Mensagem icone={Building2} titulo="Nenhuma academia aqui" texto={lista.length === 0 ? 'Quando alguém criar uma academia, ela aparece nesta lista.' : 'Mude a busca ou o filtro.'} />}
                {achadas.map((a, i) => (
                  <Item
                    key={a.id}
                    titulo={a.nome}
                    detalhe={`${a.cidade}. ${plural(a.alunos, 'aluno ativo', 'alunos ativos')}, ${plural(a.unidades, 'unidade', 'unidades')}`}
                    fim={<Selo titulo={selo[a.situacao][0]} tom={selo[a.situacao][1]} />}
                    aoTocar={() => {
                      setId(a.id);
                      setVisivel(true);
                    }}
                    ultimo={i === achadas.length - 1}
                  />
                ))}
              </Cartao>
            </>
          );
        }}
      </Consulta>
      <Folha aberta={visivel} titulo={aberta?.nome ?? ''} aoFechar={() => setVisivel(false)}>
        {aberta && (
          <>
            <Selo titulo={selo[aberta.situacao][0]} tom={selo[aberta.situacao][1]} />
            <Texto cor="textoSuave">
              {aberta.cidade}. Criada em {new Date(aberta.criado_em).toLocaleDateString('pt-BR')}. {plural(aberta.alunos, 'aluno ativo', 'alunos ativos')}, {plural(aberta.unidades, 'unidade ativa', 'unidades ativas')} e {plural(aberta.equipe, 'pessoa', 'pessoas')} na equipe.
            </Texto>
            {aberta.situacao === 'ativa' && <Botao titulo="Suspender academia" variante="perigo" largo aoTocar={() => setConfirmar(true)} />}
            {aberta.situacao === 'suspensa' && <Botao titulo="Reativar academia" largo carregando={executando} aoTocar={() => void executar(() => mudar(false), { sucesso: 'Academia reativada.' }).then((ok) => ok && setVisivel(false))} />}
          </>
        )}
        <Confirmacao
          aberta={confirmar}
          titulo={`Suspender ${aberta?.nome ?? ''}?`}
          texto="Toda a equipe perde o acesso agora. Nada é apagado, e você pode reativar quando quiser."
          acao="Suspender"
          aoFechar={() => setConfirmar(false)}
          aoConfirmar={() => {
            setConfirmar(false);
            void executar(() => mudar(true), { sucesso: 'Academia suspensa.', desfazer: () => mudar(false) }).then((ok) => ok && setVisivel(false));
          }}
        />
      </Folha>
    </Pagina>
  );
}

export default function TelaCentral() {
  return <Porta>{(acesso) => (acesso.admin ? <Central /> : <Redirect href="/" />)}</Porta>;
}
