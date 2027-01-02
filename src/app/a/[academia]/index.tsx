import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { listarPapeis, useAcesso } from '@/dados/acesso';
import { useAlunos } from '@/dados/alunos';
import { useAtestados, useAtrasados } from '@/dados/atrasados';
import { useEquipe, useUnidades } from '@/dados/consultas';
import { useInteressados } from '@/dados/interessados';
import { noGrupo, useGraduacao } from '@/dados/graduacao';
import { reais, useCobrancas, usePlanos, useResumo, type Resumo } from '@/dados/financeiro';
import { usePedidos } from '@/dados/loja';
import { usePendencias } from '@/dados/matricula';
import { usePresencasDoDia } from '@/dados/presenca';
import { useRetencao } from '@/dados/retencao';
import { useAgenda, useTurmas } from '@/dados/turmas';
import { hojeIso } from '@/dados/validar';
import { AulaDaVez } from '@/telas/AulaDaVez';
import { AvisosNoInicio, SinoNoTitulo } from '@/telas/Avisos';
import { CheckinHoje } from '@/telas/CheckinHoje';
import { AvisoChamadas } from '@/telas/EnvioChamadas';
import { Evolucao, GraficoDoMes } from '@/telas/Graficos';
import { LinhaAula } from '@/telas/LinhaAula';
import { PainelFamilia } from '@/telas/PainelFamilia';
import { useTema } from '@/tema/Tema';
import { espaco, raio } from '@/tema/tokens';
import { Cartao, Indicador, Item, Progresso } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Award, CalendarCheck, CircleAlert, GraduationCap, LifeBuoy, MapPin, Wallet } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Texto } from '@/ui/Texto';

type Passo = { titulo: string; detalhe: string; feito: boolean; href: string };

/** Primeiros passos. Cada um se completa sozinho quando o dado existe. */
function PrimeirosPassos({ passos }: { passos: Passo[] }) {
  const { cores } = useTema();
  const router = useRouter();
  const faltam = passos.filter((p) => !p.feito);
  const feitos = passos.length - faltam.length;
  if (faltam.length === 0) return null;
  return (
    <Secao titulo="Deixe a academia pronta">
      <Cartao semPreenchimento>
        <View style={{ padding: 20, paddingBottom: espaco.sm, gap: espaco.xs }}>
          <Texto variante="rotulo" cor="textoSuave">
            {feitos} de {passos.length} feitos
          </Texto>
          <Progresso valor={feitos / passos.length} rotulo="Primeiros passos" />
        </View>
        {faltam.map((p, i) => (
          <Item
            key={p.titulo}
            titulo={p.titulo}
            detalhe={p.detalhe}
            inicio={
              <View style={{ width: 24, height: 24, borderRadius: raio.cheio, borderWidth: 2, borderColor: cores.bordaControle }} />
            }
            aoTocar={() => router.push(p.href as Href)}
            ultimo={i === faltam.length - 1}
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
  const promessas = useAtrasados(academia.id, pode('cobrancas.ver')).data?.devedores.filter((d) => d.quebrou).length ?? 0;
  const atestados = useAtestados(academia.id, pode('alunos.contato')).data?.length ?? 0;
  const interessados = useInteressados(academia.id, pode('interessados.gerenciar')).data?.abertos ?? [];
  const aulas = interessados.filter((i) => i.hoje);
  const chamar = interessados.filter((i) => i.falar && !i.hoje).length;
  const itens = [
    ...(aulas.length > 0 ? [{ titulo: aulas.length === 1 ? '1 aula experimental hoje' : `${aulas.length} aulas experimentais hoje`, detalhe: aulas.map((i) => `${i.nome.split(' ')[0]}${i.experimental_hora ? ` às ${i.experimental_hora}` : ''}`).join(', '), href: 'interessados' }] : []),
    ...(chamar > 0 ? [{ titulo: chamar === 1 ? '1 interessado para chamar' : `${chamar} interessados para chamar`, detalhe: 'Procuraram a academia', href: 'interessados' }] : []),
    ...(promessas > 0 ? [{ titulo: promessas === 1 ? '1 promessa de pagamento vencida' : `${promessas} promessas de pagamento vencidas`, detalhe: 'O dia combinado passou e não pagou', href: 'financeiro/atrasados' }] : []),
    ...(comprovantes > 0 ? [{ titulo: comprovantes === 1 ? '1 comprovante para conferir' : `${comprovantes} comprovantes para conferir`, detalhe: 'Pagamentos informados pelos alunos', href: 'financeiro?grupo=comprovantes' }] : []),
    ...(separar > 0 ? [{ titulo: separar === 1 ? '1 pedido da loja para separar' : `${separar} pedidos da loja para separar`, detalhe: 'Já estão pagos', href: 'vendas' }] : []),
    ...(data && data.matriculas > 0 ? [{ titulo: data.matriculas === 1 ? '1 matrícula para analisar' : `${data.matriculas} matrículas para analisar`, detalhe: 'Enviadas pelo link da academia', href: 'matriculas' }] : []),
    ...(data?.exclusoes ?? []).map((e) => ({ titulo: `${e.nome} pediu a exclusão dos dados`, detalhe: `Em ${new Date(e.pedido_em).toLocaleDateString('pt-BR')}. Inative o aluno e exclua pela ficha`, href: `alunos/${e.id}` })),
    ...(atestados > 0 ? [{ titulo: atestados === 1 ? '1 atestado vencido ou perto de vencer' : `${atestados} atestados vencidos ou perto de vencer`, detalhe: 'Peça um novo ao aluno', href: 'atestados' }] : []),
  ];
  if (itens.length === 0) return null;
  return (
    <Secao titulo="Precisa de você">
      <Cartao semPreenchimento>
        {itens.map((x, i) => (
          <Item key={x.titulo} titulo={x.titulo} detalhe={x.detalhe} aoTocar={() => router.push(`/a/${academia.id}/${x.href}` as Href)} ultimo={i === itens.length - 1} />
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
    <Pagina titulo={`Olá, ${acesso?.conta.nome.split(' ')[0] ?? ''}`} texto={academia.nome} acao={<SinoNoTitulo />}>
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

  const ir = (r: string) => () => router.push(`${base}/${r}` as Href);
  const mes = `${hojeIso().slice(0, 7)}-01`;
  const temNumeros = contagem || presentes !== undefined || aptos !== undefined || risco;
  const coluna = { flexGrow: 1, flexBasis: 280, minWidth: 0, gap: espaco.md } as const;

  return (
    <Pagina titulo={`Olá, ${acesso?.conta.nome.split(' ')[0] ?? ''}`} texto={`${academia.nome}. Sua função: ${listarPapeis(academia.papeis)}.`} acao={<SinoNoTitulo />}>
      <AvisosNoInicio />
      <AvisoChamadas />
      {ehFamilia && <CheckinHoje />}
      {ehProfessor && agenda.data && <AulaDaVez aulas={agenda.data.aulas} />}
      {(temNumeros || dinheiro) && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.md }}>
          {dinheiro && <CartaoCaixa r={dinheiro} />}
          {temNumeros && (
            <View style={{ ...coluna, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'stretch' }}>
              {contagem && <Indicador principal titulo="Alunos ativos" valor={`${contagem.ativo}`} detalhe={contagem.trancado > 0 ? `${contagem.trancado} ${contagem.trancado === 1 ? 'trancado' : 'trancados'}` : undefined} icone={GraduationCap} aoTocar={ir('alunos')} />}
              {presentes !== undefined && <Indicador titulo="Presenças hoje" valor={`${presentes}`} detalhe={esperando > 0 ? `${esperando} esperando confirmação` : undefined} tom="alerta" icone={CalendarCheck} aoTocar={ir('presencas')} />}
              {aptos !== undefined && <Indicador titulo="Aptos a graduar" valor={`${aptos}`} icone={Award} aoTocar={ir('graduacao')} />}
              {risco?.usa_presenca && <Indicador titulo="Em risco" valor={`${risco.abertos.length}`} detalhe={falar > 0 ? `${falar} para falar agora` : undefined} tom="alerta" icone={LifeBuoy} aoTocar={ir('retencao')} />}
            </View>
          )}
          <GraficoDoMes mes={mes} />
        </View>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.lg, alignItems: 'flex-start' }}>
        <View style={{ ...coluna, flexGrow: 2, flexBasis: 280, gap: espaco.lg }}>
          <Secao titulo={ehProfessor ? 'Suas aulas de hoje' : 'Aulas de hoje'}>
            <Cartao semPreenchimento>
              <Consulta consulta={agenda} linhas={2}>
                {({ aulas }) => {
                  const lista = ehProfessor ? aulas.filter((a) => a.minha) : aulas;
                  return lista.length === 0 ? (
                    <View style={{ padding: 20 }}>
                      <Texto cor="textoSuave">{ehProfessor ? 'Você não tem aula hoje.' : 'Nenhuma aula hoje.'}</Texto>
                    </View>
                  ) : (
                    lista.map((a, i) => <LinhaAula key={a.id} aula={a} ultimo={i === lista.length - 1} comUnidade={(unidades.data?.length ?? 0) > 1} />)
                  );
                }}
              </Consulta>
            </Cartao>
          </Secao>
        </View>
        <View style={{ ...coluna, gap: espaco.lg }}>
          <Pendencias />
          <PrimeirosPassos passos={passos} />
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
        </View>
      </View>
      {(pode('alunos.ver') || pode('financeiro.ver')) && (
        <Secao titulo="Evolução">
          <Evolucao />
        </Secao>
      )}
    </Pagina>
  );
}

/** O dinheiro do mês em um lugar só: quanto entrou, quanto falta e quem está atrasado. */
function CartaoCaixa({ r }: { r: Resumo }) {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const ir = (fim = '') => () => router.push(`/a/${academia.id}/financeiro${fim}` as Href);
  const esperado = r.recebido + r.a_receber;
  return (
    <Cartao style={{ flexGrow: 1, flexBasis: 280 }}>
      <View style={{ gap: espaco.xxs }}>
        <Texto variante="rotulo" cor="textoSuave">
          Recebido no mês
        </Texto>
        <Texto variante="numero" style={{ fontSize: 34, lineHeight: 42 }}>
          {reais(r.recebido)}
        </Texto>
      </View>
      <View style={{ gap: espaco.xs }}>
        <Progresso valor={esperado > 0 ? r.recebido / esperado : 0} rotulo="Recebido, do esperado no mês" />
        <Texto variante="legenda" cor="textoSuave">
          {r.a_receber > 0 ? `Ainda vence ${reais(r.a_receber)} neste mês` : 'Nada mais a vencer neste mês'}
        </Texto>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
        <Botao titulo="Financeiro" icone={Wallet} aoTocar={ir()} />
        <Botao titulo="Ver pagas" variante="secundario" aoTocar={ir('?grupo=pagas')} />
      </View>
      <View style={{ flexDirection: 'row' }}>
        <Indicador titulo="Atrasado" valor={reais(r.atrasado)} detalhe={r.devedores > 0 ? (r.devedores === 1 ? '1 pessoa' : `${r.devedores} pessoas`) : 'Ninguém em atraso'} tom={r.devedores > 0 ? 'perigo' : 'sucesso'} icone={CircleAlert} aoTocar={ir(pode('cobrancas.ver') ? '/atrasados' : '')} />
      </View>
    </Cartao>
  );
}
