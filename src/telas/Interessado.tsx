import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { dataDe } from '@/dados/avisos';
import { faltaResposta, montarConvite, nomeMotivo, nomeOrigem, qualMensagem, quandoAula, situacaoInteressado, type Interessado, type Interessados, type MotivoFim, type Origem } from '@/dados/interessados';
import { linkWhatsApp } from '@/dados/retencao';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { useAgenda } from '@/dados/turmas';
import { hojeIso, horaValida, lerData, mascaraData, mascaraHora, mascaraTelefone, mostrarData, somarDias, telefoneValido } from '@/dados/validar';
import { espaco } from '@/tema/tokens';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { MessageCircle, Phone } from '@/ui/icones';
import { Secao } from '@/ui/Pagina';
import { Confirmacao, Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';
import { Filtro } from '@/ui/Selecao';
import { lista, Opcoes } from './Contato';

const Erro = ({ texto }: { texto?: string }) =>
  texto ? (
    <Texto cor="perigo" role="alert">
      {texto}
    </Texto>
  ) : null;

/** As aulas do dia escolhido. Com uma delas marcada, a pessoa entra na chamada do professor. */
function AulasDoDia({ dia, turma, hora, aoEscolher }: { dia: string; turma: string | null; hora: string; aoEscolher: (turma: string | null, hora: string) => void }) {
  const { academia } = useAcademia();
  const { data } = useAgenda(academia.id, dia, 1);
  if (!data) return null;
  const aulas = data.aulas.filter((a) => a.data === dia && a.situacao === 'agendada');
  if (aulas.length === 0) return <Texto cor="textoSuave">Nenhuma aula na agenda neste dia.</Texto>;
  const unidades = new Set(aulas.map((a) => a.unidade_id)).size > 1;
  return (
    <View style={{ gap: espaco.xs }}>
      <Texto variante="rotulo">Em qual aula</Texto>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
        {aulas.map((a) => {
          const ativo = a.turma_id === turma && a.hora === hora;
          return <Filtro key={a.id} titulo={`${a.hora} ${a.turma}${unidades ? `, ${a.unidade}` : ''}`} ativo={ativo} aoMudar={() => aoEscolher(ativo ? null : a.turma_id, a.hora)} />;
        })}
      </View>
      <Texto variante="legenda" cor="textoSuave">
        {turma ? 'O nome aparece na chamada desta aula.' : 'Escolha a aula para o nome aparecer na chamada do professor.'}
      </Texto>
    </View>
  );
}

function Formulario({ i, aoFechar }: { i?: Interessado; aoFechar: () => void }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [d, setD] = useState({ nome: i?.nome ?? '', telefone: mascaraTelefone(i?.telefone ?? ''), origem: i?.origem, dia: i?.experimental_em ? mostrarData(i.experimental_em) : '', hora: i?.experimental_hora ?? '', turma: i?.turma_id ?? null, observacao: i?.observacao ?? '' });
  const [erro, setErro] = useState<string>();
  const mudar = (parte: Partial<typeof d>) => setD({ ...d, ...parte });
  const dia = lerData(d.dia);
  const salvar = async () => {
    if (d.nome.trim().length < 2) return setErro('Informe o nome.');
    if (!telefoneValido(d.telefone)) return setErro('Informe o WhatsApp com DDD.');
    if (!d.origem) return setErro('Diga de onde a pessoa veio.');
    if (d.dia !== '' && !dia) return setErro('Dia da experimental: use dia/mês/ano.');
    if (d.hora !== '' && !horaValida(d.hora)) return setErro('Horário: use o formato 19:00.');
    setErro(undefined);
    const p = { nome: d.nome, telefone: d.telefone, origem: d.origem, observacao: d.observacao, experimental_em: dia, experimental_hora: d.hora, turma: d.turma };
    if (await executar(() => chamar('salvar_interessado', { p_academia: academia.id, p_interessado: i?.id ?? null, p }), { sucesso: i ? 'Alterações salvas.' : 'Interessado na lista.', aoErro: setErro })) aoFechar();
  };
  return (
    <>
      <Campo rotulo="Nome" valor={d.nome} aoMudar={(nome) => mudar({ nome })} maxLength={120} ajuda="Para criança, o nome do responsável." />
      <Campo rotulo="WhatsApp" valor={d.telefone} aoMudar={(v) => mudar({ telefone: mascaraTelefone(v) })} inputMode="tel" placeholder="(00) 00000-0000" />
      <Opcoes<Origem> titulo="De onde veio" opcoes={lista(nomeOrigem)} valor={d.origem} aoMudar={(origem) => mudar({ origem })} />
      <View style={{ flexDirection: 'row', gap: espaco.sm }}>
        <View style={{ flex: 3 }}>
          <Campo rotulo="Dia da experimental" valor={d.dia} aoMudar={(v) => mudar({ dia: mascaraData(v), turma: null })} inputMode="numeric" placeholder="dd/mm/aaaa" />
        </View>
        <View style={{ flex: 2 }}>
          <Campo rotulo="Horário" valor={d.hora} aoMudar={(v) => mudar({ hora: mascaraHora(v), turma: null })} inputMode="numeric" placeholder="19:00" />
        </View>
      </View>
      {dia ? (
        <AulasDoDia dia={dia} turma={d.turma} hora={d.hora} aoEscolher={(turma, hora) => mudar({ turma, hora })} />
      ) : (
        <Texto variante="legenda" cor="textoSuave">
          Sem dia marcado, a pessoa fica em Falar agora.
        </Texto>
      )}
      <Campo rotulo="Observação (opcional)" valor={d.observacao} aoMudar={(observacao) => mudar({ observacao })} maxLength={300} multiline ajuda="Ex.: quer treinar à noite. Não escreva dados de saúde." />
      <Erro texto={erro} />
      <Botao titulo={i ? 'Salvar' : 'Guardar interessado'} largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}

function Depois({ i, aoFechar }: { i: Interessado; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const [dias, setDias] = useState('3');
  const [erro, setErro] = useState<string>();
  const salvar = async () => {
    if (await executar(() => chamar('adiar_interessado', { p_interessado: i.id, p_data: somarDias(hojeIso(), Number(dias)) }), { sucesso: 'Contato anotado.', aoErro: setErro })) aoFechar();
  };
  return (
    <>
      <Opcoes titulo="Falar de novo" opcoes={[1, 3, 7, 15, 30].map((n) => ({ valor: `${n}`, titulo: n === 1 ? 'Amanhã' : `Em ${n} dias` }))} valor={dias} aoMudar={setDias} />
      <Erro texto={erro} />
      <Botao titulo="Guardar" largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}

function NaoFechou({ i, aoFechar }: { i: Interessado; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const [motivo, setMotivo] = useState<MotivoFim>();
  const [erro, setErro] = useState<string>();
  const salvar = async () => {
    if (!motivo) return setErro('Diga o motivo.');
    if (await executar(() => chamar('encerrar_interessado', { p_interessado: i.id, p_fim: 'desistiu', p_motivo: motivo }), { sucesso: 'Encerrado.', aoErro: setErro })) aoFechar();
  };
  return (
    <>
      <Opcoes<MotivoFim> titulo="Por que não fechou" opcoes={lista(nomeMotivo)} valor={motivo} aoMudar={setMotivo} />
      <Texto cor="textoSuave">Você pode chamar de novo pela lista de encerrados. Depois de seis meses, os dados são apagados.</Texto>
      <Erro texto={erro} />
      <Botao titulo="Encerrar" largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}

type Tela = 'ver' | 'editar' | 'depois' | 'nao_fechou';
function Ver({ i, d, irPara, aoFechar }: { i: Interessado; d: Interessados; irPara: (t: Tela) => void; aoFechar: () => void }) {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const { executar, executando } = useAcao();
  const [texto, setTexto] = useState(() => montarConvite(i, d.mensagens, academia.nome));
  const [confirmar, setConfirmar] = useState<'aluno' | 'apagar' | null>(null);
  const perguntar = faltaResposta(i, hojeIso());
  const marcada = i.experimental_em !== null && i.veio === null;
  const marcar = (veio: boolean) => void executar(() => chamar('marcar_experimental', { p_interessado: i.id, p_veio: veio }), { sucesso: veio ? 'Anotado. Bom momento para convidar.' : 'Anotado. Vale chamar para outro dia.' });
  // No dia da aula quem encerra o assunto é a resposta "veio" ou "faltou"; antes, só lembrar não muda nada.
  const falou = () => (marcada ? aoFechar() : irPara('depois'));
  return (
    <>
      <Texto cor="textoSuave">
        {`${mascaraTelefone(i.telefone)}. ${nomeOrigem[i.origem]}, desde ${dataDe(i.criado_em)}.${i.contatado_em ? ` Último contato em ${dataDe(i.contatado_em)}.` : ''}`}
      </Texto>
      {i.observacao && <Texto>{i.observacao}</Texto>}
      {i.mudou && <Texto cor="alerta">{situacaoInteressado(i, hojeIso())}</Texto>}
      {perguntar && (
        <Secao titulo={`Aula experimental ${quandoAula(i)}`} texto={i.turma ? `${i.turma}. O professor também pode responder na chamada.` : undefined}>
          <View style={{ flexDirection: 'row', gap: espaco.xs }}>
            <View style={{ flex: 1 }}>
              <Botao titulo="Veio" largo desativado={executando} aoTocar={() => marcar(true)} />
            </View>
            <View style={{ flex: 1 }}>
              <Botao titulo="Faltou" variante="secundario" largo desativado={executando} aoTocar={() => marcar(false)} />
            </View>
          </View>
        </Secao>
      )}
      {d.demonstracao ? (
        <Texto cor="textoSuave">Academia de demonstração: nenhuma mensagem é enviada de verdade.</Texto>
      ) : (
        (!perguntar || i.hoje) && (
          <>
            <Campo rotulo="Mensagem" valor={texto} aoMudar={setTexto} maxLength={900} multiline linhas={6} ajuda="Abre no seu WhatsApp, e você confirma o envio por lá." />
            <Botao
              titulo="Abrir no WhatsApp"
              icone={MessageCircle}
              variante={perguntar ? 'secundario' : 'primario'}
              largo
              desativado={texto.trim() === ''}
              aoTocar={() => {
                void Linking.openURL(linkWhatsApp(i.telefone, texto.trim()));
                falou();
              }}
            />
            <Botao
              titulo="Ligar"
              icone={Phone}
              variante="secundario"
              largo
              aoTocar={() => {
                void Linking.openURL(`tel:+55${i.telefone}`);
                falou();
              }}
            />
          </>
        )
      )}
      {!marcada && <Botao titulo="Já falei, marcar retorno" variante={d.demonstracao ? 'primario' : 'discreto'} largo aoTocar={() => irPara('depois')} />}
      <Secao titulo="Como terminou">
        {pode('alunos.editar') && <Botao titulo="Cadastrar como aluno" variante="secundario" largo aoTocar={() => (aoFechar(), router.push(`/a/${academia.id}/alunos/novo?interessado=${i.id}` as Href))} />}
        <Botao titulo="Já tem cadastro de aluno" variante="secundario" largo aoTocar={() => setConfirmar('aluno')} />
        <Botao titulo="Não fechou" variante="secundario" largo aoTocar={() => irPara('nao_fechou')} />
      </Secao>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: espaco.xs }}>
        <Botao titulo={qualMensagem(i) === 'interessado' ? 'Editar ou marcar aula' : 'Editar ou remarcar'} variante="discreto" aoTocar={() => irPara('editar')} />
        <Botao titulo="Apagar" rotulo="Apagar interessado" variante="discreto" aoTocar={() => setConfirmar('apagar')} />
      </View>
      <Confirmacao
        aberta={confirmar === 'aluno'}
        titulo="Virou aluno?"
        texto="Use quando a matrícula já foi feita, pelo link ou pela recepção. O telefone e a observação daqui são apagados: passa a valer a ficha."
        acao="Virou aluno"
        tom="primario"
        aoFechar={() => setConfirmar(null)}
        aoConfirmar={() => {
          setConfirmar(null);
          void executar(() => chamar('encerrar_interessado', { p_interessado: i.id, p_fim: 'aluno' }), { sucesso: 'Mais um aluno!' }).then((ok) => ok && aoFechar());
        }}
      />
      <Confirmacao
        aberta={confirmar === 'apagar'}
        titulo="Apagar este interessado?"
        texto="Use para corrigir um engano ou quando a pessoa pedir. Não dá para desfazer, e ela sai também das contas de origem."
        acao="Apagar de vez"
        aoFechar={() => setConfirmar(null)}
        aoConfirmar={() => {
          setConfirmar(null);
          void executar(() => chamar('apagar_interessado', { p_interessado: i.id }), { sucesso: 'Interessado apagado.' }).then((ok) => ok && aoFechar());
        }}
      />
    </>
  );
}

const titulos: Record<Exclude<Tela, 'ver'>, string> = { editar: 'Editar interessado', depois: 'Quando falar de novo', nao_fechou: 'Não fechou' };
function Conteudo({ i, d, tela, irPara, aoFechar }: { i?: Interessado; d: Interessados; tela: Tela; irPara: (t: Tela) => void; aoFechar: () => void }) {
  if (!i || tela === 'editar') return <Formulario i={i} aoFechar={aoFechar} />;
  if (tela === 'depois') return <Depois i={i} aoFechar={aoFechar} />;
  if (tela === 'nao_fechou') return <NaoFechou i={i} aoFechar={aoFechar} />;
  // A chave refaz a mensagem quando a resposta da aula muda.
  return <Ver key={`${qualMensagem(i)}${i.mudou}`} i={i} d={d} irPara={irPara} aoFechar={aoFechar} />;
}

/** Sem `i`, cadastra um novo. */
export function FolhaInteressado({ i, d, aberta, aoFechar }: { i?: Interessado; d: Interessados; aberta: boolean; aoFechar: () => void }) {
  const [tela, setTela] = useState<Tela>('ver');
  const fechar = () => {
    setTela('ver');
    aoFechar();
  };
  return (
    <Folha aberta={aberta} titulo={!i ? 'Novo interessado' : tela === 'ver' ? i.nome : titulos[tela]} aoFechar={fechar}>
      {aberta && <Conteudo key={`${i?.id}${tela}`} i={i} d={d} tela={tela} irPara={setTela} aoFechar={fechar} />}
    </Folha>
  );
}
