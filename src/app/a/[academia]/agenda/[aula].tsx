import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { DIAS } from '@/dados/horarios';
import { chamar } from '@/dados/supabase';
import { avisoDaFila, fimDaAula, nomes, ocupacao, useAula, useProfessores, type AlunoAula, type AulaCompleta } from '@/dados/turmas';
import { useAcao } from '@/dados/useAcao';
import { agoraIso, diaDaSemana, idade, mostrarData } from '@/dados/validar';
import { AulasFamilia } from '@/telas/AulasFamilia';
import { EscolherAluno } from '@/telas/EscolherAluno';
import { seloDaAula } from '@/telas/LinhaAula';
import { PlanoAula } from '@/telas/PlanoAula';
import { espaco } from '@/tema/tokens';
import { Avatar, Cartao, Item, Progresso } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { ClipboardList, QrCodeIcone, UserPlus } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Confirmacao, Folha, useAviso } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

function Detalhe({ aula }: { aula: AulaCompleta }) {
  const router = useRouter();
  const avisar = useAviso();
  const { academia, ehEquipe, pode } = useAcademia();
  const { executar, executando } = useAcao();
  const [folha, setFolha] = useState<'incluir' | 'cancelar' | 'professor'>('incluir');
  const [visivel, setVisivel] = useState(false);
  const [retirar, setRetirar] = useState<AlunoAula | null>(null);
  const [motivo, setMotivo] = useState('');
  const professores = useProfessores(academia.id, aula.pode_mudar);
  const abrir = (f: typeof folha) => {
    setFolha(f);
    setVisivel(true);
  };
  const fechar = () => setVisivel(false);
  const aberta = aula.situacao === 'agendada' && !aula.terminou;
  const comecou = `${aula.data} ${aula.hora}` <= agoraIso();
  const confirmados = aula.alunos?.filter((a) => a.tipo !== 'espera') ?? [];
  const fila = aula.alunos?.filter((a) => a.tipo === 'espera') ?? [];
  const planeja = pode('aulas.planejar') && (aula.minha || academia.papeis.some((p) => p === 'dono' || p === 'gestor'));
  const lotada = aula.ocupadas >= aula.vagas;

  const sair = async (a: AlunoAula) => {
    let chamados: string[] = [];
    const ok = await executar(async () => {
      chamados = await chamar<string[]>('cancelar_reserva', { p_aula: aula.id, p_aluno: a.id });
    });
    if (ok) avisar({ texto: avisoDaFila(a.tipo === 'espera' ? `${a.nome} saiu da espera.` : 'Reserva cancelada.', chamados) });
  };
  const lista = (l: AlunoAula[]) => (
    <Cartao semPreenchimento>
      {l.map((a, i) => (
        <Item
          key={a.id}
          titulo={a.nome}
          detalhe={`${aula.alertas[a.id] ? `Saúde: ${aula.alertas[a.id]}. ` : ''}${a.nascimento ? `${idade(a.nascimento)} anos. ` : ''}${a.tipo === 'fixo' ? 'Lugar fixo na turma' : a.tipo === 'espera' ? `${i + 1}º da fila` : aula.exige_reserva ? 'Reserva' : 'Aula avulsa'}`}
          inicio={<Avatar nome={a.nome} />}
          fim={aula.pode_reservar && aberta && a.tipo !== 'fixo' ? <Botao titulo="Retirar" variante="discreto" aoTocar={() => setRetirar(a)} /> : undefined}
          ultimo={i === l.length - 1}
        />
      ))}
    </Cartao>
  );

  return (
    <>
      <Cartao>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco.sm }}>
          <Texto variante="subtitulo" style={{ flexGrow: 1 }}>
            {DIAS[diaDaSemana(aula.data)]}, {mostrarData(aula.data)}
          </Texto>
          {seloDaAula(aula)}
        </View>
        <Texto>
          {aula.hora} às {fimDaAula(aula)}. {aula.unidade}
        </Texto>
        <Texto cor="textoSuave">
          {nomes(aula.professores)}
          {aula.substituta ? ' (substituto)' : ''}
        </Texto>
        {aula.situacao === 'cancelada' && <Texto cor="perigo">Motivo: {aula.motivo ?? 'não informado'}</Texto>}
        <Progresso valor={Math.min(1, aula.ocupadas / aula.vagas)} rotulo={ocupacao(aula)} />
        <Texto variante="rotulo" cor="textoSuave">
          {ocupacao(aula)}
        </Texto>
      </Cartao>

      {aula.pode_chamar && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
          <Botao titulo={aula.chamada_encerrada ? 'Ver chamada' : aula.presentes > 0 ? 'Continuar chamada' : 'Iniciar chamada'} icone={ClipboardList} aoTocar={() => router.push(`/a/${academia.id}/chamada/${aula.id}` as Href)} />
          {aberta && !aula.chamada_encerrada && pode('presenca.chamada') && <Botao titulo="QR da aula" icone={QrCodeIcone} variante="secundario" aoTocar={() => router.push(`/a/${academia.id}/chamada/${aula.id}/qr` as Href)} />}
        </View>
      )}
      {(aula.presentes > 0 || aula.pendentes > 0) && ehEquipe && (
        <Texto cor="textoSuave">
          {aula.presentes} {aula.presentes === 1 ? 'presente' : 'presentes'}
          {aula.pendentes > 0 ? `, ${aula.pendentes} esperando confirmação` : ''}.
        </Texto>
      )}

      {planeja && aula.situacao === 'agendada' && <PlanoAula aula={aula.id} comecou={comecou} />}

      {aula.familia.length > 0 && (
        <Secao titulo="Sua reserva nesta aula">
          <AulasFamilia aberta={aberta && !comecou} linhas={aula.familia.map((f) => ({ chave: f.id, aula: aula.id, aluno: f.id, nome: f.nome.split(' ')[0], titulo: f.nome, estado: f.estado }))} />
        </Secao>
      )}

      {aula.pode_reservar && aberta && (
        <Botao titulo={lotada ? 'Colocar na espera' : aula.exige_reserva ? 'Reservar para aluno' : 'Incluir aula avulsa'} icone={UserPlus} largo aoTocar={() => abrir('incluir')} />
      )}

      {aula.alunos ? (
        <>
          <Secao titulo="Alunos">
            {confirmados.length > 0 ? (
              lista(confirmados)
            ) : (
              <Cartao>
                <Texto cor="textoSuave">{aula.exige_reserva ? 'Ninguém reservou ainda.' : 'Nenhum aluno nesta aula.'}</Texto>
              </Cartao>
            )}
          </Secao>
          {fila.length > 0 && (
            <Secao titulo="Espera" texto="Quando uma vaga abre, o primeiro da fila entra sozinho.">
              {lista(fila)}
            </Secao>
          )}
        </>
      ) : ehEquipe && (
        <Texto cor="textoSuave">Só os professores desta turma e quem cuida dos alunos veem os nomes.</Texto>
      )}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
        <Botao titulo="Ver turma" variante="secundario" aoTocar={() => router.push(`/a/${academia.id}/turmas/${aula.turma_id}` as Href)} />
        {aula.pode_mudar && aberta && <Botao titulo="Trocar professor" variante="secundario" aoTocar={() => abrir('professor')} />}
        {aula.pode_mudar && aberta && <Botao titulo="Cancelar aula" variante="perigo" aoTocar={() => abrir('cancelar')} />}
        {aula.pode_mudar && !aula.terminou && aula.cancelada_por === 'pessoa' && (
          <Botao titulo="Reabrir aula" carregando={executando} aoTocar={() => void executar(() => chamar('mudar_aula', { p_aula: aula.id, p_cancelar: false }), { sucesso: 'Aula reaberta, com as mesmas reservas.' })} />
        )}
      </View>

      <Folha aberta={visivel} titulo={folha === 'incluir' ? 'Escolher aluno' : folha === 'cancelar' ? 'Cancelar aula' : 'Professor desta aula'} aoFechar={fechar}>
        {folha === 'incluir' && visivel && (
          <EscolherAluno
            fora={aula.alunos?.map((a) => a.id) ?? []}
            idades={aula}
            aoEscolher={async (a, fora) => {
              let s = '';
              const ok = await executar(async () => {
                s = await chamar<string>('reservar_aula', { p_aula: aula.id, p_aluno: a.id, p_fora_da_idade: fora });
              });
              if (!ok) return;
              fechar();
              avisar({ texto: s === 'espera' ? `${a.nome} entrou na espera.` : `${a.nome} está na aula.` });
            }}
          />
        )}
        {folha === 'cancelar' && (
          <>
            <Texto>
              {confirmados.length + fila.length > 0 ? `${confirmados.length + fila.length} ${confirmados.length + fila.length === 1 ? 'aluno está' : 'alunos estão'} nesta aula. O sistema ainda não envia avisos: combine com eles por fora.` : 'Nenhum aluno está nesta aula.'} Só esta data é cancelada.
            </Texto>
            <Campo rotulo="Motivo (opcional)" valor={motivo} aoMudar={setMotivo} maxLength={200} />
            <Botao
              titulo="Cancelar aula"
              variante="perigo"
              largo
              carregando={executando}
              aoTocar={() =>
                void executar(() => chamar('mudar_aula', { p_aula: aula.id, p_cancelar: true, p_motivo: motivo }), {
                  sucesso: 'Aula cancelada.',
                  desfazer: () => chamar('mudar_aula', { p_aula: aula.id, p_cancelar: false }),
                }).then((ok) => ok && fechar())
              }
            />
          </>
        )}
        {folha === 'professor' && (
          <Consulta consulta={professores}>
            {(lista) => {
              const trocar = (id: string | null) =>
                void executar(() => chamar('trocar_professor', { p_aula: aula.id, p_vinculo: id }), { sucesso: 'Professor atualizado nesta aula.', desfazer: () => chamar('trocar_professor', { p_aula: aula.id, p_vinculo: aula.substituto_id }) }).then((ok) => ok && fechar());
              return (
                <>
                  <Texto cor="textoSuave">A troca vale só para esta data.</Texto>
                  <Cartao semPreenchimento>
                    {lista.length === 0 && (
                      <View style={{ padding: espaco.md }}>
                        <Texto cor="textoSuave">Ninguém na equipe tem a função de professor. Dê essa função em Equipe.</Texto>
                      </View>
                    )}
                    {lista.map((p, i) => (
                      <Item key={p.id} titulo={p.nome} detalhe={p.id === aula.substituto_id ? 'Substituto escolhido' : undefined} inicio={<Avatar nome={p.nome} />} aoTocar={() => trocar(p.id)} ultimo={i === lista.length - 1} />
                    ))}
                  </Cartao>
                  {aula.substituta && <Botao titulo="Voltar ao professor da turma" variante="secundario" largo aoTocar={() => trocar(null)} />}
                </>
              );
            }}
          </Consulta>
        )}
      </Folha>
      <Confirmacao
        aberta={retirar !== null}
        titulo={`Retirar ${retirar?.nome ?? ''}?`}
        texto={retirar?.tipo !== 'espera' && fila.length > 0 ? `A vaga passa para ${fila[0].nome}, primeiro da fila.` : 'O aluno sai só desta aula.'}
        acao="Retirar"
        aoFechar={() => setRetirar(null)}
        aoConfirmar={() => {
          const a = retirar;
          setRetirar(null);
          if (a) void sair(a);
        }}
      />
    </>
  );
}

export default function TelaAula() {
  const { academia } = useAcademia();
  const { aula: id } = useLocalSearchParams<{ aula: string }>();
  const aula = useAula(id);
  return (
    <Pagina titulo={aula.data?.turma ?? 'Aula'} voltarPara={`/a/${academia.id}/agenda${aula.data ? `?dia=${aula.data.data}` : ''}`}>
      <Consulta consulta={aula}>{(a) => <Detalhe key={a.id} aula={a} />}</Consulta>
    </Pagina>
  );
}
