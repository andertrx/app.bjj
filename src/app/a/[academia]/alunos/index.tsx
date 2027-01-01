import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { nomeSituacao, useAlunos, type SituacaoAluno } from '@/dados/alunos';
import { useUnidades } from '@/dados/consultas';
import { mensagemDoErro } from '@/dados/erros';
import { usePendencias } from '@/dados/matricula';
import { idade } from '@/dados/validar';
import { espaco } from '@/tema/tokens';
import { Avatar, Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { CarregandoLista, Mensagem, SemPermissao } from '@/ui/Estados';
import { CircleAlert, ClipboardList, FileUp, GraduationCap, Search, UserPlus } from '@/ui/icones';
import { descreverFaixa } from '@/ui/Faixa';
import { Pagina } from '@/ui/Pagina';
import { Filtro } from '@/ui/Selecao';
import { useEspera } from '@/ui/useEspera';

const SITUACOES: SituacaoAluno[] = ['ativo', 'trancado', 'inativo'];

function Atalhos() {
  const router = useRouter();
  const { academia } = useAcademia();
  const quantos = usePendencias(academia.id).data?.matriculas ?? 0;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
      <Botao titulo={quantos > 0 ? `Matrículas (${quantos})` : 'Matrículas'} icone={ClipboardList} variante="secundario" aoTocar={() => router.push(`/a/${academia.id}/matriculas` as Href)} />
      <Botao titulo="Importar" icone={FileUp} variante="secundario" aoTocar={() => router.push(`/a/${academia.id}/alunos/importar` as Href)} />
    </View>
  );
}

export default function Alunos() {
  const router = useRouter();
  const { academia, pode, veAlunos } = useAcademia();
  const inicial = useLocalSearchParams<{ situacao?: SituacaoAluno }>().situacao;
  const [busca, setBusca] = useState('');
  const [situacao, setSituacao] = useState<SituacaoAluno | null>(inicial && SITUACOES.includes(inicial) ? inicial : 'ativo');
  const [unidade, setUnidade] = useState<string | null>(null);
  const procurado = useEspera(busca.trim());
  const unidades = useUnidades(academia.id);
  const consulta = useAlunos(academia.id, { busca: procurado, situacao, unidade }, veAlunos);
  const base = `/a/${academia.id}/alunos`;

  if (!veAlunos) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}`)} />;

  const lista = consulta.data?.pages.flatMap((p) => p.alunos);
  const contagem = consulta.data?.pages[0].contagem;
  const nenhumCadastrado = contagem && !procurado && !unidade && contagem.ativo + contagem.trancado + contagem.inativo === 0;
  const novo = () => router.push(`${base}/novo` as Href);

  return (
    <Pagina titulo="Alunos" texto={pode('alunos.ver') ? undefined : 'Alunos das suas turmas.'} acao={pode('alunos.editar') ? <Botao titulo="Novo aluno" icone={UserPlus} aoTocar={novo} /> : undefined}>
      {nenhumCadastrado ? (
        <>
          <Mensagem
            icone={GraduationCap}
            titulo="Nenhum aluno ainda"
            texto={pode('alunos.editar') ? 'Cadastre o primeiro. Leva menos de um minuto.' : 'Quando alguém entrar nas suas turmas, aparece aqui.'}
            acao={pode('alunos.editar') ? { titulo: 'Cadastrar aluno', aoTocar: novo } : undefined}
          />
          {pode('alunos.editar') && <Atalhos />}
        </>
      ) : (
        <>
          {pode('alunos.editar') && <Atalhos />}
          <Campo tipo="busca" rotulo="Aluno, responsável ou matrícula" valor={busca} aoMudar={setBusca} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
            {SITUACOES.map((s) => (
              <Filtro key={s} titulo={`${nomeSituacao[s]}s`} ativo={situacao === s} quantidade={contagem?.[s]} aoMudar={(v) => setSituacao(v ? s : null)} />
            ))}
            {(unidades.data?.length ?? 0) > 1 && unidades.data!.map((u) => <Filtro key={u.id} titulo={u.nome} ativo={unidade === u.id} aoMudar={(v) => setUnidade(v ? u.id : null)} />)}
          </View>
          <Cartao semPreenchimento>
            {!lista && consulta.error && <Mensagem icone={CircleAlert} titulo="Não foi possível carregar" texto={mensagemDoErro(consulta.error)} acao={{ titulo: 'Tentar de novo', aoTocar: () => void consulta.refetch() }} />}
            {!lista && !consulta.error && <CarregandoLista linhas={5} />}
            {lista?.length === 0 && <Mensagem icone={Search} titulo="Nenhum aluno encontrado" texto="Mude a busca ou os filtros." />}
            {lista?.map((a, i) => (
              <Item
                key={a.id}
                titulo={a.nome}
                detalhe={`${idade(a.nascimento)} anos. ${a.faixa ? `${descreverFaixa(a.faixa, a.faixa.grau)}. ` : ''}Matrícula ${a.matricula}${(unidades.data?.length ?? 0) > 1 ? `. ${a.unidade}` : ''}`}
                inicio={<Avatar nome={a.nome} corFaixa={a.faixa?.cor} />}
                fim={a.situacao === 'ativo' ? undefined : <Selo titulo={nomeSituacao[a.situacao]} tom={a.situacao === 'trancado' ? 'alerta' : 'neutro'} />}
                aoTocar={() => router.push(`${base}/${a.id}` as Href)}
                ultimo={i === lista.length - 1}
              />
            ))}
          </Cartao>
          {consulta.hasNextPage && <Botao titulo="Ver mais alunos" variante="secundario" largo carregando={consulta.isFetchingNextPage} aoTocar={() => void consulta.fetchNextPage()} />}
        </>
      )}
    </Pagina>
  );
}
