import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { noGrupo, nomeDoPasso, oQueFalta, useGraduacao, useTrilhas, type AlunoGraduacao, type Grupo } from '@/dados/graduacao';
import { hojeIso } from '@/dados/validar';
import { FotoAluno } from '@/telas/FotoAluno';
import { Graduar, InformarFaixa } from '@/telas/Graduar';
import { useTema } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Cartao, Item } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { Mensagem, SemPermissao } from '@/ui/Estados';
import { descreverFaixa } from '@/ui/Faixa';
import { Award, Check } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';
import { Filtro } from '@/ui/Selecao';
import { Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';
import { Toque } from '@/ui/Toque';

const grupos: { valor: Grupo; titulo: string; vazio: string }[] = [
  { valor: 'aptos', titulo: 'Aptos', vazio: 'Ninguém cumpre as exigências do próximo passo ainda.' },
  { valor: 'perto', titulo: 'Quase lá', vazio: 'Ninguém passou de três quartos do caminho.' },
  { valor: 'sem', titulo: 'Sem faixa', vazio: 'Todos os alunos ativos têm a faixa informada.' },
  { valor: 'todos', titulo: 'Com faixa', vazio: 'Nenhum aluno com faixa informada.' },
];

function detalhe(a: AlunoGraduacao, peca: (s: string) => string): string {
  if (!a.informada) return peca('Faixa não informada');
  const atual = descreverFaixa(a.faixa, a.grau);
  const p = a.proximo;
  if (!p) return atual;
  if (p.tipo === 'trilha') return `${atual}. Já pode mudar de trilha pela idade`;
  return `${atual}. ${p.apto ? `Apto: ${nomeDoPasso(p)}` : p.livre ? `Próximo: ${nomeDoPasso(p)}` : `Para ${nomeDoPasso(p)}: ${oQueFalta(p, hojeIso()).join('. ')}`}`;
}

/** Só entra em lote quem está apto ao próprio próximo passo, ou quem está sem faixa. */
const selecionavel = (a: AlunoGraduacao, g: Grupo) => (g === 'sem' ? a.pode_informar : g === 'aptos' && a.pode && a.informada && a.proximo?.tipo !== 'trilha');

function Marcador({ nome, marcado, aoTocar }: { nome: string; marcado: boolean; aoTocar: () => void }) {
  const { cores } = useTema();
  return (
    <Toque role="checkbox" aria-checked={marcado} aria-label={`Selecionar ${nome}`} onPress={aoTocar} style={{ width: 48, minHeight: 68, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: marcado ? 0 : 2, borderColor: cores.bordaControle, backgroundColor: marcado ? cores.destaque : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{marcado && <Check size={18} color={cores.sobreDestaque} strokeWidth={3} />}</View>
    </Toque>
  );
}

function Lista({ alunos, grupo, aoTrocar }: { alunos: AlunoGraduacao[]; grupo: Grupo; aoTrocar: (g: Grupo) => void }) {
  const router = useRouter();
  const { academia, peca } = useAcademia();
  const [busca, setBusca] = useState('');
  const [marcados, setMarcados] = useState<string[]>([]);
  const [folha, setFolha] = useState<'graduar' | 'informar' | null>(null);
  const texto = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const lista = alunos.filter((a) => noGrupo(a, grupo) && texto(a.nome).includes(texto(busca.trim())));
  const possiveis = lista.filter((a) => selecionavel(a, grupo));
  const escolhidos = possiveis.filter((a) => marcados.includes(a.id));
  // A folha continua aberta com os certificados depois que as pessoas saem da lista.
  const [naFolha, setNaFolha] = useState<AlunoGraduacao[]>([]);
  const fechar = () => {
    setFolha(null);
    setMarcados([]);
  };
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
        {grupos.map((g) => (
          <Filtro
            key={g.valor}
            titulo={peca(g.titulo)}
            quantidade={alunos.filter((a) => noGrupo(a, g.valor)).length}
            ativo={g.valor === grupo}
            aoMudar={() => {
              setMarcados([]);
              aoTrocar(g.valor);
            }}
          />
        ))}
      </View>
      {alunos.length > 8 && <Campo rotulo="Buscar aluno" tipo="busca" placeholder="Buscar aluno" valor={busca} aoMudar={setBusca} />}
      {possiveis.length > 1 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco.xs }}>
          <Botao titulo={escolhidos.length === possiveis.length ? 'Limpar seleção' : 'Selecionar todos'} variante="secundario" aoTocar={() => setMarcados(escolhidos.length === possiveis.length ? [] : possiveis.map((a) => a.id))} />
        </View>
      )}
      <Cartao semPreenchimento>
        {lista.length === 0 && <Mensagem icone={Award} titulo="Ninguém aqui" texto={busca ? 'Mude a busca.' : peca(grupos.find((g) => g.valor === grupo)!.vazio)} />}
        {lista.map((a, i) => (
          <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
            {possiveis.length > 0 && (selecionavel(a, grupo) ? <Marcador nome={a.nome} marcado={marcados.includes(a.id)} aoTocar={() => setMarcados((m) => (m.includes(a.id) ? m.filter((x) => x !== a.id) : [...m, a.id]))} /> : <View style={{ width: 48 }} />)}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Item titulo={a.nome} detalhe={detalhe(a, peca)} inicio={<FotoAluno nome={a.nome} foto={a.foto} corFaixa={a.informada ? a.faixa.cor : undefined} />} aoTocar={() => router.push(`/a/${academia.id}/alunos/${a.id}` as Href)} ultimo={i === lista.length - 1} />
            </View>
          </View>
        ))}
      </Cartao>
      {escolhidos.length > 0 && (
        <Botao
          titulo={grupo === 'sem' ? peca(`Informar faixa de ${escolhidos.length}`) : `Graduar ${escolhidos.length}`}
          icone={Award}
          largo
          aoTocar={() => {
            setNaFolha(escolhidos);
            setFolha(grupo === 'sem' ? 'informar' : 'graduar');
          }}
        />
      )}
      <Folha aberta={folha !== null} titulo={folha === 'informar' ? peca('Faixa atual') : naFolha.length === 1 ? `Graduar ${naFolha[0].nome.split(' ')[0]}` : 'Graduar'} aoFechar={fechar}>
        {folha === 'graduar' && <Graduar pessoas={naFolha} aoFechar={fechar} />}
        {folha === 'informar' && <InformarFaixa pessoas={naFolha} aoFechar={fechar} />}
      </Folha>
    </>
  );
}

export default function Graduacao() {
  const router = useRouter();
  const { academia, peca, pode, ehDono } = useAcademia();
  const { grupo } = useLocalSearchParams<{ grupo?: Grupo }>();
  const consulta = useGraduacao(academia.id, pode('graduacao.ver'));
  const trilhas = useTrilhas(academia.id);
  if (!pode('graduacao.ver')) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}` as Href)} />;
  const aConferir = trilhas.data?.some((t) => !t.conferida_em);
  return (
    <Pagina titulo="Graduação" texto="O sistema mostra quem cumpre as exigências. Quem gradua é o professor.">
      {aConferir && (
        <Cartao>
          <Texto>As exigências vieram de um modelo inicial e ainda precisam ser conferidas com a sua federação.</Texto>
          {pode('graduacao.configurar') && <Botao titulo={peca('Conferir faixas e exigências')} variante="secundario" aoTocar={() => router.push(`/a/${academia.id}/ajustes/graduacao` as Href)} />}
        </Cartao>
      )}
      {ehDono && !pode('graduacao.registrar') && (
        <Cartao>
          <Texto cor="textoSuave">Você acompanha, mas ainda não registra graduações. Se você também dá aula, libere para a função Dono em Permissões.</Texto>
          <Botao titulo="Abrir permissões" variante="discreto" aoTocar={() => router.push(`/a/${academia.id}/ajustes/permissoes` as Href)} />
        </Cartao>
      )}
      <Consulta consulta={consulta} linhas={5}>
        {(alunos) => <Lista alunos={alunos} grupo={grupos.some((g) => g.valor === grupo) ? grupo! : 'aptos'} aoTrocar={(g) => router.setParams({ grupo: g })} />}
      </Consulta>
    </Pagina>
  );
}
