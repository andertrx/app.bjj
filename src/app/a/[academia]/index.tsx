import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { listarPapeis, useAcesso } from '@/dados/acesso';
import { useAlunos } from '@/dados/alunos';
import { useEquipe, useUnidades } from '@/dados/consultas';
import { noGrupo, useGraduacao } from '@/dados/graduacao';
import { reais, useCobrancas, usePlanos, useResumo } from '@/dados/financeiro';
import { usePedidos } from '@/dados/loja';
import { usePendencias } from '@/dados/matricula';
import { usePresencasDoDia } from '@/dados/presenca';
import { useRetencao } from '@/dados/retencao';
import { useAgenda, useTurmas } from '@/dados/turmas';
import { hojeIso } from '@/dados/validar';
import { AulaDaVez } from '@/telas/AulaDaVez';
import { AvisosNoInicio, Sino } from '@/telas/Avisos';
import { CheckinHoje } from '@/telas/CheckinHoje';
import { AvisoChamadas } from '@/telas/EnvioChamadas';
import { LinhaAula } from '@/telas/LinhaAula';
import { PainelFamilia } from '@/telas/PainelFamilia';
import { useTema } from '@/tema/Tema';
import { espaco, raio } from '@/tema/tokens';
import { Cartao, Indicador, Item, Progresso } from '@/ui/Basicos';
import { Consulta } from '@/ui/Consulta';
import { Check, MapPin } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Texto } from '@/ui/Texto';

type Passo = { titulo: string; detalhe: string; feito: boolean; href: string };

/** Primeiros passos. Cada um se completa sozinho quando o dado existe. */
function PrimeirosPassos({ passos }: { passos: Passo[] }) {
  const { cores } = useTema();
  const router = useRouter();
  const feitos = passos.filter((p) => p.feito).length;
  if (feitos === passos.length) return null;
  return (
    <Secao titulo="Deixe a academia pronta">
      <Cartao semPreenchimento>
        <View style={{ padding: espaco.md, gap: espaco.xs }}>
          <Texto variante="rotulo" cor="textoSuave">
            {feitos} de {passos.length} feitos
          </Texto>
          <Progresso valor={feitos / passos.length} rotulo="Primeiros passos" />
        </View>
        {passos.map((p, i) => (
          <Item
            key={p.titulo}
            titulo={p.titulo}
            detalhe={p.feito ? 'Feito' : p.detalhe}
            inicio={
              <View style={{ width: 28, height: 28, borderRadius: raio.cheio, alignItems: 'center', justifyContent: 'center', borderWidth: p.feito ? 0 : 2, borderColor: cores.bordaControle, backgroundColor: p.feito ? cores.sucessoFundo : 'transparent' }}>
                {p.feito && <Check size={18} color={cores.sucesso} strokeWidth={2.6} />}
              </View>
            }
            aoTocar={p.feito ? undefined : () => router.push(p.href as Href)}
            ultimo={i === passos.length - 1}
          />
        ))}
      </Cartao>
    </Secao>
  );
}

function Pendencias() {
  const router = useRouter();
  const { academia, pode, ehDono } = useAcademia();
  const { data } = usePendencias(academia.id, pode('alunos.editar') || ehDono);
  const comprovantes = useCobrancas(academia.id, 'comprovantes', '', pode('cobrancas.receber')).data?.pages[0].contagem.comprovantes ?? 0;
  const separar = usePedidos(academia.id, 'novo', pode('loja.vender')).data?.pages[0].separar ?? 0;
  if ((data ? data.matriculas + data.exclusoes.length : 0) + comprovantes + separar === 0) return null;
  const itens = [
    ...(comprovantes > 0 ? [{ titulo: comprovantes === 1 ? '1 comprovante para conferir' : `${comprovantes} comprovantes para conferir`, detalhe: 'Pagamentos informados pelas famílias', href: 'financeiro?grupo=comprovantes' }] : []),
    ...(separar > 0 ? [{ titulo: separar === 1 ? '1 pedido da loja para separar' : `${separar} pedidos da loja para separar`, detalhe: 'Já estão pagos', href: 'vendas' }] : []),
    ...(data && data.matriculas > 0 ? [{ titulo: data.matriculas === 1 ? '1 matrícula para analisar' : `${data.matriculas} matrículas para analisar`, detalhe: 'Enviadas pelo link da academia', href: 'matriculas' }] : []),
    ...(data?.exclusoes ?? []).map((e) => ({ titulo: `${e.nome} pediu a exclusão dos dados`, detalhe: `Em ${new Date(e.pedido_em).toLocaleDateString('pt-BR')}. Inative o aluno e exclua pela ficha`, href: `alunos/${e.id}` })),
  ];
  return (
    <Secao titulo="Precisa de você">
      <Cartao semPreenchimento>
        {itens.map((x, i) => (
          <Item key={x.href} titulo={x.titulo} detalhe={x.detalhe} aoTocar={() => router.push(`/a/${academia.id}/${x.href}` as Href)} ultimo={i === itens.length - 1} />
        ))}
      </Cartao>
    </Secao>
  );
}

/** Alunos e responsáveis têm um início próprio; a equipe vê o painel da academia. */
export default function Inicio() {
  const { academia, ehEquipe } = useAcademia();
  const { data: acesso } = useAcesso();
  if (ehEquipe) return <InicioAcademia />;
  return (
    <Pagina titulo={`Olá, ${acesso?.conta.nome.split(' ')[0] ?? ''}`} texto={academia.nome} acao={<Sino />}>
      <AvisosNoInicio />
      <PainelFamilia />
    </Pagina>
  );
}

function InicioAcademia() {
  const { cores } = useTema();
  const { academia, pode, ehProfessor, ehFamilia } = useAcademia();
  const { data: acesso } = useAcesso();
  const unidades = useUnidades(academia.id);
  const equipe = useEquipe(academia.id, pode('equipe.gerenciar'));
  const alunos = useAlunos(academia.id, {}, pode('alunos.ver'));
  const turmas = useTurmas(academia.id);
  const agenda = useAgenda(academia.id, hojeIso(), 1);
  const router = useRouter();
  const doDia = usePresencasDoDia(academia.id, hojeIso(), pode('presenca.chamada'));
  const graduacao = useGraduacao(academia.id, pode('graduacao.ver'));
  const dinheiro = useResumo(academia.id, `${hojeIso().slice(0, 7)}-01`, pode('financeiro.ver')).data;
  const planos = usePlanos(academia.id, pode('financeiro.planos'));
  const risco = useRetencao(academia.id, pode('retencao.ver')).data;
  const falar = risco?.abertos.filter((r) => r.falar).length ?? 0;
  const aptos = graduacao.data?.filter((a) => noGrupo(a, 'aptos')).length;
  const contar = (s: string) => doDia.data?.reduce((n, a) => n + a.alunos.filter((x) => x.situacao === s).length, 0);
  const presentes = contar('confirmada');
  const esperando = contar('pendente') ?? 0;
  const contagem = alunos.data?.pages[0].contagem;
  const base = `/a/${academia.id}`;

  const pronto = unidades.data && turmas.data && (equipe.data || !pode('equipe.gerenciar')) && (contagem || !pode('alunos.ver'));
  const passos: Passo[] = pronto
    ? [
        ...(pode('academia.editar') ? [{ titulo: 'Colocar a logo', detalhe: 'Ela aparece para a equipe e nos convites', feito: academia.logo !== null, href: `${base}/ajustes/identidade` }] : []),
        ...(pode('unidades.gerenciar') ? [{ titulo: 'Informar o endereço', detalhe: 'Para todos saberem onde é o treino', feito: unidades.data.some((u) => u.endereco), href: `${base}/ajustes/unidades` }] : []),
        ...(pode('equipe.gerenciar') ? [{ titulo: 'Convidar a equipe', detalhe: 'Professores, recepção e gestores', feito: (equipe.data?.pessoas.length ?? 0) > 1 || (equipe.data?.convites.length ?? 0) > 0, href: `${base}/equipe` }] : []),
        ...(pode('turmas.gerenciar') ? [{ titulo: 'Criar a primeira turma', detalhe: 'Com dias, horários e vagas', feito: turmas.data.length > 0, href: `${base}/turmas/nova` }] : []),
        ...(pode('alunos.editar') && contagem ? [{ titulo: 'Cadastrar o primeiro aluno', detalhe: 'Com o responsável, se for menor de idade', feito: contagem.ativo + contagem.trancado + contagem.inativo > 0, href: `${base}/alunos/novo` }] : []),
        ...(planos.data ? [{ titulo: 'Criar o primeiro plano', detalhe: 'Para as mensalidades saírem sozinhas', feito: planos.data.planos.length > 0, href: `${base}/financeiro/planos` }] : []),
      ]
    : [];

  return (
    <Pagina titulo={`Olá, ${acesso?.conta.nome.split(' ')[0] ?? ''}`} texto={`${academia.nome}. Sua função: ${listarPapeis(academia.papeis)}.`} acao={<Sino />}>
      <AvisosNoInicio />
      <AvisoChamadas />
      {ehFamilia && <CheckinHoje />}
      {ehProfessor && agenda.data && <AulaDaVez aulas={agenda.data.aulas} />}
      <Pendencias />
      <PrimeirosPassos passos={passos} />
      <Secao titulo={ehProfessor ? 'Suas aulas de hoje' : 'Aulas de hoje'}>
        <Cartao semPreenchimento>
          <Consulta consulta={agenda} linhas={2}>
            {({ aulas }) => {
              const lista = ehProfessor ? aulas.filter((a) => a.minha) : aulas;
              return lista.length === 0 ? (
                <View style={{ padding: espaco.md }}>
                  <Texto cor="textoSuave">{ehProfessor ? 'Você não tem aula hoje.' : 'Nenhuma aula hoje.'}</Texto>
                </View>
              ) : (
                lista.map((a, i) => <LinhaAula key={a.id} aula={a} ultimo={i === lista.length - 1} comUnidade={(unidades.data?.length ?? 0) > 1} />)
              );
            }}
          </Consulta>
        </Cartao>
      </Secao>
      {(contagem || presentes !== undefined || aptos !== undefined || dinheiro || risco) && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
          {presentes !== undefined && <Indicador titulo="Presenças hoje" valor={`${presentes}`} detalhe={esperando > 0 ? `${esperando} esperando confirmação` : undefined} tom="alerta" aoTocar={() => router.push(`${base}/presencas` as Href)} />}
          {aptos !== undefined && <Indicador titulo="Aptos a graduar" valor={`${aptos}`} aoTocar={() => router.push(`${base}/graduacao` as Href)} />}
          {risco?.usa_presenca && <Indicador titulo="Em risco" valor={`${risco.abertos.length}`} detalhe={falar > 0 ? `${falar} para falar agora` : undefined} tom="alerta" aoTocar={() => router.push(`${base}/retencao` as Href)} />}
          {dinheiro && <Indicador titulo="Recebido no mês" valor={reais(dinheiro.recebido)} aoTocar={() => router.push(`${base}/financeiro?grupo=pagas` as Href)} />}
          {dinheiro && <Indicador titulo="Atrasado" valor={reais(dinheiro.atrasado)} detalhe={dinheiro.devedores > 0 ? (dinheiro.devedores === 1 ? '1 pessoa' : `${dinheiro.devedores} pessoas`) : undefined} tom="perigo" aoTocar={() => router.push(`${base}/financeiro?grupo=atrasadas` as Href)} />}
          {contagem && <Indicador titulo="Alunos ativos" valor={`${contagem.ativo}`} aoTocar={() => router.push(`${base}/alunos` as Href)} />}
          {contagem && <Indicador titulo="Trancados" valor={`${contagem.trancado}`} aoTocar={() => router.push(`${base}/alunos?situacao=trancado` as Href)} />}
        </View>
      )}
      <Secao titulo="Unidades">
        <Cartao semPreenchimento>
          <Consulta consulta={unidades} linhas={1}>
            {(lista) => {
              const ativas = lista.filter((u) => u.ativa);
              return ativas.map((u, i) => <Item key={u.id} titulo={u.nome} detalhe={u.endereco ?? 'Endereço ainda não informado'} inicio={<MapPin size={22} color={cores.textoSuave} />} ultimo={i === ativas.length - 1} />);
            }}
          </Consulta>
        </Cartao>
      </Secao>
    </Pagina>
  );
}
