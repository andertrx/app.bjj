import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { chamar } from '@/dados/supabase';
import { avisoDaFila, faixaDeIdade, nomes, ocupacao, resumoHorarios, useTurma, type AlunoTurma, type TurmaCompleta } from '@/dados/turmas';
import { useAcao } from '@/dados/useAcao';
import { idade, mostrarData } from '@/dados/validar';
import { EscolherAluno } from '@/telas/EscolherAluno';
import { espaco } from '@/tema/tokens';
import { Avatar, Cartao, Item, Progresso, Selo } from '@/ui/Basicos';
import { Botao, BotaoIcone } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Pencil, UserPlus, X } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Confirmacao, Folha, useAviso } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

function Detalhe({ turma }: { turma: TurmaCompleta }) {
  const router = useRouter();
  const avisar = useAviso();
  const { academia, pode } = useAcademia();
  const { executar, executando } = useAcao();
  const [incluir, setIncluir] = useState(false);
  const [retirar, setRetirar] = useState<AlunoTurma | null>(null);
  const [desativar, setDesativar] = useState(false);
  const inscritos = turma.alunos?.filter((a) => a.situacao === 'inscrito') ?? [];
  const fila = turma.alunos?.filter((a) => a.situacao === 'espera') ?? [];
  const ativar = (v: boolean) => chamar('ativar_turma', { p_turma: turma.id, p_ativa: v });

  const sair = async (a: AlunoTurma) => {
    let chamados: string[] = [];
    const ok = await executar(async () => {
      chamados = await chamar<string[]>('retirar_da_turma', { p_turma: turma.id, p_aluno: a.id });
    });
    if (ok) avisar({ texto: avisoDaFila(`${a.nome} saiu da turma.`, chamados) });
  };
  const lista = (l: AlunoTurma[]) => (
    <Cartao semPreenchimento>
      {l.map((a, i) => (
        <Item
          key={a.id}
          titulo={a.nome}
          detalhe={`${idade(a.nascimento)} anos. ${a.situacao === 'espera' ? `${i + 1}º da fila` : `Desde ${mostrarData(a.desde)}`}`}
          inicio={<Avatar nome={a.nome} />}
          fim={
            <View style={{ flexDirection: 'row' }}>
              <Botao titulo="Ficha" variante="discreto" aoTocar={() => router.push(`/a/${academia.id}/alunos/${a.id}` as Href)} />
              {turma.pode_inscrever && <BotaoIcone icone={X} rotulo={`Retirar ${a.nome}`} aoTocar={() => setRetirar(a)} />}
            </View>
          }
          ultimo={i === l.length - 1}
        />
      ))}
    </Cartao>
  );

  return (
    <>
      <Cartao>
        {!turma.ativa && (
          <View style={{ flexDirection: 'row' }}>
            <Selo titulo="Desativada" />
          </View>
        )}
        <Texto variante="destaque">{resumoHorarios(turma.horarios)}</Texto>
        <Texto cor="textoSuave">
          {nomes(turma.professores)}. {turma.unidade}
          {faixaDeIdade(turma) ? `. ${faixaDeIdade(turma)}` : ''}
        </Texto>
        {turma.exige_reserva ? (
          <Texto cor="textoSuave">{turma.vagas} {turma.vagas === 1 ? 'vaga' : 'vagas'} por aula, com reserva aula por aula.</Texto>
        ) : (
          <>
            <Progresso valor={Math.min(1, turma.inscritos / turma.vagas)} rotulo="Vagas ocupadas" />
            <Texto variante="rotulo" cor="textoSuave">
              {ocupacao({ ...turma, ocupadas: turma.inscritos })}
            </Texto>
          </>
        )}
      </Cartao>

      {turma.pode_inscrever && turma.ativa && <Botao titulo="Incluir aluno" icone={UserPlus} largo aoTocar={() => setIncluir(true)} />}

      {turma.alunos ? (
        <>
          <Secao titulo="Alunos">
            {inscritos.length > 0 ? (
              lista(inscritos)
            ) : (
              <Cartao>
                <Texto cor="textoSuave">Nenhum aluno nesta turma ainda.</Texto>
              </Cartao>
            )}
          </Secao>
          {fila.length > 0 && (
            <Secao titulo="Espera" texto="Quando uma vaga abre, o primeiro da fila entra sozinho.">
              {lista(fila)}
            </Secao>
          )}
        </>
      ) : (
        <Texto cor="textoSuave">Só os professores desta turma e quem cuida dos alunos veem os nomes.</Texto>
      )}

      {pode('turmas.gerenciar') &&
        (turma.ativa ? (
          <Botao titulo="Desativar turma" variante="secundario" largo aoTocar={() => setDesativar(true)} />
        ) : (
          <Botao titulo="Reativar turma" largo carregando={executando} aoTocar={() => void executar(() => ativar(true), { sucesso: 'Turma reativada.' })} />
        ))}

      <Folha aberta={incluir} titulo="Escolher aluno" aoFechar={() => setIncluir(false)}>
        {incluir && (
          <EscolherAluno
            fora={turma.alunos?.map((a) => a.id) ?? []}
            idades={turma}
            aoEscolher={async (a, fora) => {
              let s = '';
              const ok = await executar(async () => {
                s = await chamar<string>('inscrever_aluno', { p_turma: turma.id, p_aluno: a.id, p_fora_da_idade: fora });
              });
              if (!ok) return;
              setIncluir(false);
              avisar({ texto: s === 'espera' ? `Turma sem vaga: ${a.nome} entrou na espera.` : `${a.nome} entrou na turma.` });
            }}
          />
        )}
      </Folha>
      <Confirmacao
        aberta={retirar !== null}
        titulo={`Retirar ${retirar?.nome ?? ''} da turma?`}
        texto={retirar?.situacao === 'inscrito' && fila.length > 0 ? `A vaga pode passar para ${fila[0].nome}, primeiro da fila.` : 'O histórico do aluno continua guardado.'}
        acao="Retirar"
        aoFechar={() => setRetirar(null)}
        aoConfirmar={() => {
          const a = retirar;
          setRetirar(null);
          if (a) void sair(a);
        }}
      />
      <Confirmacao
        aberta={desativar}
        titulo={`Desativar ${turma.nome}?`}
        texto="As próximas aulas saem da agenda. As que já aconteceram e a lista de alunos continuam guardadas."
        acao="Desativar"
        aoFechar={() => setDesativar(false)}
        aoConfirmar={() => {
          setDesativar(false);
          void executar(() => ativar(false), { sucesso: 'Turma desativada.', desfazer: () => ativar(true) });
        }}
      />
    </>
  );
}

export default function TelaTurma() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const { turma: id } = useLocalSearchParams<{ turma: string }>();
  const turma = useTurma(id);
  return (
    <Pagina
      titulo={turma.data?.nome ?? 'Turma'}
      voltarPara={`/a/${academia.id}/turmas`}
      acao={pode('turmas.gerenciar') && turma.data ? <Botao titulo="Editar" icone={Pencil} variante="secundario" aoTocar={() => router.push(`/a/${academia.id}/turmas/${id}/editar` as Href)} /> : undefined}>
      <Consulta consulta={turma}>{(t) => <Detalhe key={t.id} turma={t} />}</Consulta>
    </Pagina>
  );
}
