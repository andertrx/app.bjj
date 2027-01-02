import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { aplicar, encerrar, marcar, reabrirNoAparelho, useChamada, useFila, type AlunoChamada, type Chamada, type Marca, type Visita } from '@/dados/chamada';
import { DIAS } from '@/dados/horarios';
import { chamar } from '@/dados/supabase';
import { fimDaAula } from '@/dados/turmas';
import { useAcao } from '@/dados/useAcao';
import { diaDaSemana, idade, mostrarData } from '@/dados/validar';
import { SituacaoEnvio } from '@/telas/EnvioChamadas';
import { EscolherAluno } from '@/telas/EscolherAluno';
import { FotoAluno } from '@/telas/FotoAluno';
import { useTema } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Avatar, Cartao, Selo } from '@/ui/Basicos';
import { Botao, BotaoIcone } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Erro, Mensagem, SemPermissao } from '@/ui/Estados';
import { Check, Clock, HeartPulse, QrCodeIcone, Undo2, UserPlus, X } from '@/ui/icones';
import { descreverFaixa, Faixa } from '@/ui/Faixa';
import { Pagina, Secao } from '@/ui/Pagina';
import { Confirmacao, Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';
import { Toque } from '@/ui/Toque';

const frequencia = (a: AlunoChamada) => (a.treinos30 === null ? 'Incluído agora' : a.treinos30 === 0 ? 'Nenhum treino em 30 dias' : `${a.treinos30} ${a.treinos30 === 1 ? 'treino' : 'treinos'} em 30 dias`);

function LinhaAluno({ a, ultimo, aoAbrir, children }: { a: AlunoChamada; ultimo: boolean; aoAbrir: () => void; children?: ReactNode }) {
  const { cores } = useTema();
  const notas = [a.eu ? 'Você: outra pessoa da equipe confirma' : null, a.atrasado ? 'Chegou com atraso' : null, a.lugar === null ? 'Fora da turma' : a.lugar === 'espera' ? 'Estava na espera' : null].filter(Boolean);
  const detalhe = [...notas, ...(a.faixa ? [descreverFaixa(a.faixa, a.faixa.grau)] : []), frequencia(a)].join('. ');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 68, paddingRight: espaco.xs, borderBottomWidth: ultimo ? 0 : 1, borderColor: cores.borda }}>
      <Toque onPress={aoAbrir} aria-label={[`Ver ${a.nome}`, a.alerta && `Atenção: ${a.alerta}`, detalhe].filter(Boolean).join('. ')} fundoSobre={cores.elevado} style={{ flex: 1, minWidth: 0, minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: espaco.sm, paddingVertical: espaco.sm, paddingLeft: espaco.md }}>
        <FotoAluno nome={a.nome} foto={a.foto} corFaixa={a.faixa?.cor} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Texto variante="destaque" numberOfLines={2}>
            {a.nome}
          </Texto>
          <Texto variante="legenda" cor="textoSuave">
            {detalhe}
          </Texto>
          {a.alerta && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <HeartPulse size={14} color={cores.alerta} />
              <Texto variante="legenda" cor="alerta" numberOfLines={2} style={{ flex: 1 }}>
                {a.alerta}
              </Texto>
            </View>
          )}
        </View>
      </Toque>
      {children}
    </View>
  );
}

/** Quem veio conhecer. Vai direto para o servidor, sem passar pela fila do aparelho. */
function Visitas({ aula, visitas }: { aula: string; visitas: Visita[] }) {
  const { cores } = useTema();
  const { executar } = useAcao();
  const responder = (v: Visita, veio: boolean | null) =>
    void executar(() => chamar('marcar_visita', { p_aula: aula, p_interessado: v.id, p_veio: veio }), { sucesso: veio === null ? 'Resposta desfeita.' : veio ? 'Anotado. A recepção já pode convidar.' : 'Anotado. A recepção pode remarcar.' });
  return (
    <Secao titulo="Aula experimental" texto="Ainda não é aluno. Diga se a pessoa veio.">
      <Cartao semPreenchimento>
        {visitas.map((v, i) => (
          <View key={v.id} style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.sm, minHeight: 68, paddingVertical: espaco.sm, paddingLeft: espaco.md, paddingRight: espaco.xs, borderBottomWidth: i === visitas.length - 1 ? 0 : 1, borderColor: cores.borda }}>
            <Avatar nome={v.nome} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Texto variante="destaque" numberOfLines={2}>
                {v.nome}
              </Texto>
              <Texto variante="legenda" cor="textoSuave">
                {v.veio === null ? 'Veio conhecer?' : v.veio ? 'Veio' : 'Faltou'}
              </Texto>
            </View>
            {v.veio === null ? (
              <>
                <BotaoIcone icone={X} rotulo={`${v.nome} faltou`} aoTocar={() => responder(v, false)} />
                <BotaoIcone icone={Check} rotulo={`${v.nome} veio`} aoTocar={() => responder(v, true)} />
              </>
            ) : (
              <BotaoIcone icone={Undo2} rotulo={`Desfazer resposta de ${v.nome}`} aoTocar={() => responder(v, null)} />
            )}
          </View>
        ))}
      </Cartao>
    </Secao>
  );
}

function FichaRapida({ a, aoFechar }: { a: AlunoChamada; aoFechar: () => void }) {
  const router = useRouter();
  const { academia } = useAcademia();
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
        <FotoAluno nome={a.nome} foto={a.foto} tamanho={72} />
        <View style={{ flex: 1, gap: espaco.xxs }}>
          {a.faixa && <Texto variante="destaque">{descreverFaixa(a.faixa, a.faixa.grau)}</Texto>}
          {a.nascimento && <Texto>{idade(a.nascimento)} anos</Texto>}
          <Texto cor="textoSuave">{frequencia(a)}</Texto>
          {a.ultimo && <Texto cor="textoSuave">Último treino: {mostrarData(a.ultimo)}</Texto>}
        </View>
      </View>
      {a.faixa && <Faixa desenho={a.faixa} graus={a.faixa.grau} />}
      <Texto cor={a.alerta ? 'alerta' : 'textoSuave'}>{a.alerta ? `Saúde: ${a.alerta}` : 'Nenhum aviso de saúde disponível aqui.'}</Texto>
      <Botao
        titulo="Abrir ficha e observações"
        variante="secundario"
        largo
        aoTocar={() => {
          aoFechar();
          router.push(`/a/${academia.id}/alunos/${a.id}` as Href);
        }}
      />
    </>
  );
}

function Lista({ servidor }: { servidor: Chamada }) {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const { executar, executando } = useAcao();
  const pendente = useFila()[servidor.id];
  const c = aplicar(servidor, pendente);
  const [folha, setFolha] = useState<'incluir' | AlunoChamada | null>(null);
  const [fechar, setFechar] = useState(false);
  const daAula = { aula: c.id, academia: academia.id, titulo: `${c.turma}, ${mostrarData(c.data).slice(0, 5)} às ${c.hora}` };
  const visitas = c.visitas ?? [];
  const aberta = !c.chamada_encerrada;
  const de = (s: AlunoChamada['situacao']) => c.alunos.filter((a) => a.situacao === s);
  const esperando = de('pendente');
  const presentes = de('confirmada');
  const recusados = de('recusada');
  const faltam = de(null);
  const confirmaveis = esperando.filter((a) => !a.eu);
  const por = (l: AlunoChamada[], s: Marca['situacao']) => marcar(daAula, l, s);
  const abriu = new Date(c.abre_em).getTime() <= Date.now();
  const finalizar = () => {
    setFechar(false);
    encerrar(daAula);
  };
  const linhas = (l: AlunoChamada[], acoes: (a: AlunoChamada) => ReactNode) => (
    <Cartao semPreenchimento>
      {l.map((a, i) => (
        <LinhaAluno key={a.id} a={a} ultimo={i === l.length - 1} aoAbrir={() => setFolha(a)}>
          {aberta && !a.eu && <View style={{ flexDirection: 'row', alignItems: 'center' }}>{acoes(a)}</View>}
        </LinhaAluno>
      ))}
    </Cartao>
  );

  if (c.situacao === 'cancelada') return <Mensagem icone={X} titulo="Aula cancelada" texto={c.motivo ?? 'Esta aula não tem chamada.'} />;
  if (!abriu) return <Mensagem icone={Clock} titulo="Ainda é cedo" texto={`A chamada abre às ${c.abre}.`} />;
  return (
    <>
      <SituacaoEnvio p={pendente} />
      <Cartao>
        <Texto variante="subtitulo" role="status">
          {presentes.length} {presentes.length === 1 ? 'presente' : 'presentes'}
          {aberta && esperando.length > 0 ? `, ${esperando.length} esperando` : ''}
        </Texto>
        {!aberta && (
          <>
            <Selo titulo="Chamada encerrada" tom="sucesso" />
            {c.encerrada_por && <Texto cor="textoSuave">Por {c.encerrada_por}.</Texto>}
            <Botao titulo="Reabrir chamada" variante="secundario" carregando={executando} aoTocar={() => !reabrirNoAparelho(daAula) && void executar(() => chamar('reabrir_chamada', { p_aula: c.id }), { sucesso: 'Chamada reaberta.' })} />
          </>
        )}
        {aberta && (
          <View style={{ gap: espaco.xs }}>
            {confirmaveis.length > 0 && <Botao titulo={confirmaveis.length === 1 ? 'Confirmar 1 check-in' : `Confirmar todos (${confirmaveis.length})`} icone={Check} largo aoTocar={() => por(confirmaveis, 'confirmada')} />}
            <Botao titulo="Encerrar chamada" variante={confirmaveis.length > 0 ? 'secundario' : 'primario'} largo aoTocar={() => (confirmaveis.length > 0 || presentes.length === 0 ? setFechar(true) : finalizar())} />
          </View>
        )}
      </Cartao>

      {visitas.length > 0 && <Visitas aula={c.id} visitas={visitas} />}
      {esperando.length > 0 && (
        <Secao titulo="Fizeram check-in">
          {linhas(esperando, (a) => (
            <>
              <BotaoIcone icone={X} rotulo={`Recusar ${a.nome}`} aoTocar={() => por([a], 'recusada')} />
              <BotaoIcone icone={Check} rotulo={`Confirmar ${a.nome}`} aoTocar={() => por([a], 'confirmada')} />
            </>
          ))}
        </Secao>
      )}
      {faltam.length > 0 && (
        <Secao titulo={aberta ? 'Sem check-in' : 'Faltaram'} texto={aberta ? 'Esqueceu de fazer o check-in? Marque aqui.' : undefined}>
          {linhas(faltam, (a) => (
            <Botao titulo="Presente" rotulo={`Marcar ${a.nome} como presente`} variante="secundario" aoTocar={() => por([a], 'confirmada')} />
          ))}
        </Secao>
      )}
      {aberta && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
          <Botao titulo="Incluir outro aluno" icone={UserPlus} variante="secundario" aoTocar={() => setFolha('incluir')} />
          {!c.terminou && pode('presenca.chamada') && <Botao titulo="QR da aula" icone={QrCodeIcone} variante="secundario" aoTocar={() => router.push(`/a/${academia.id}/chamada/${c.id}/qr` as Href)} />}
        </View>
      )}
      {presentes.length > 0 && (
        <Secao titulo="Presentes">
          {linhas(presentes, (a) => (
            <BotaoIcone icone={Undo2} rotulo={`Desfazer presença de ${a.nome}`} aoTocar={() => por([a], 'limpar')} />
          ))}
        </Secao>
      )}
      {recusados.length > 0 && (
        <Secao titulo="Recusados">
          {linhas(recusados, (a) => (
            <BotaoIcone icone={Undo2} rotulo={`Desfazer recusa de ${a.nome}`} aoTocar={() => por([a], 'limpar')} />
          ))}
        </Secao>
      )}
      {c.alunos.length + visitas.length === 0 && (
        <Cartao>
          <Texto cor="textoSuave">Ninguém na lista ainda. Os check-ins aparecem aqui, e você pode incluir alunos.</Texto>
        </Cartao>
      )}

      <Folha aberta={folha !== null} titulo={folha === 'incluir' ? 'Incluir na chamada' : (folha?.nome ?? '')} aoFechar={() => setFolha(null)}>
        {folha === 'incluir' && (
          <EscolherAluno
            fora={c.alunos.filter((a) => a.situacao !== null).map((a) => a.id)}
            idades={c}
            aoEscolher={(a) => {
              marcar(daAula, [a], 'confirmada');
              setFolha(null);
            }}
          />
        )}
        {folha !== null && folha !== 'incluir' && <FichaRapida a={folha} aoFechar={() => setFolha(null)} />}
      </Folha>
      <Confirmacao
        aberta={fechar}
        titulo="Encerrar a chamada?"
        texto={confirmaveis.length > 0 ? `${confirmaveis.length} ${confirmaveis.length === 1 ? 'check-in ainda não foi confirmado e fica' : 'check-ins ainda não foram confirmados e ficam'} sem presença. Dá para reabrir hoje.` : 'Ninguém foi marcado como presente. Dá para reabrir hoje.'}
        acao="Encerrar mesmo assim"
        aoFechar={() => setFechar(false)}
        aoConfirmar={finalizar}
      />
    </>
  );
}

export default function TelaChamada() {
  const router = useRouter();
  const { academia } = useAcademia();
  const { aula: id } = useLocalSearchParams<{ aula: string }>();
  const consulta = useChamada(id);
  const c = consulta.data;
  const voltar = `/a/${academia.id}/agenda/${id}`;
  const negado = (consulta.error as { code?: string } | null)?.code === '42501';
  return (
    <Pagina titulo={c ? `Chamada: ${c.turma}` : 'Chamada'} texto={c && `${DIAS[diaDaSemana(c.data)]}, ${mostrarData(c.data)}, das ${c.hora} às ${fimDaAula(c)}.`} voltarPara={voltar}>
      {negado ? (
        <SemPermissao voltar={() => router.replace(voltar as Href)} />
      ) : c && c.alunos ? (
        <Lista key={c.id} servidor={c} />
      ) : c ? (
        <Erro tentarDeNovo={() => void consulta.refetch()} />
      ) : (
        <Cartao semPreenchimento>
          <Consulta consulta={consulta} linhas={5}>
            {() => null}
          </Consulta>
        </Cartao>
      )}
    </Pagina>
  );
}
