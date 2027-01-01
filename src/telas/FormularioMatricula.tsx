import { useState } from 'react';
import { View } from 'react-native';

import type { Acesso } from '@/dados/acesso';
import { faixaDeIdade, resumoHorarios } from '@/dados/turmas';
import { cabeNaIdade, useQuestionario, type PaginaMatricula } from '@/dados/matricula';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { cpfValido, hojeIso, idade, lerData, mascaraCpf, mascaraData, mascaraTelefone, mostrarData, telefoneValido } from '@/dados/validar';
import { espaco } from '@/tema/tokens';
import { Cartao, Item, Progresso } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { CarregandoLista } from '@/ui/Estados';
import { Secao } from '@/ui/Pagina';
import { Filtro, Interruptor } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';
import { Autorizar, useTermo } from './Autorizar';
import { enviarSaude, PerguntasSaude, respondeuTudo, saudeVazia } from './PerguntasSaude';
import { PARENTESCOS } from './CamposResponsavel';

const alunoVazio = { nome: '', nascimento: '', telefone: '', cpf: '', endereco: '', emergencia_nome: '', emergencia_telefone: '' };
type DadosAluno = typeof alunoVazio;
export type DadosResponsavel = { nome: string; telefone: string; cpf: string; parentesco: string };

type Etapa = 'aluno' | 'responsavel' | 'turma' | 'saude' | 'revisao';
const titulos: Record<Etapa, string> = { aluno: 'Quem vai treinar', responsavel: 'Seus dados', turma: 'Turma', saude: 'Saúde', revisao: 'Conferir e enviar' };

/** Passo a passo da matrícula. Os dados do responsável voltam prontos para o próximo filho. */
export function FormularioMatricula({ codigo, pagina, conta, responsavel, aoEnviar }: { codigo: string; pagina: PaginaMatricula; conta: Acesso['conta']; responsavel?: DadosResponsavel; aoEnviar: (nome: string, r?: DadosResponsavel) => void }) {
  const { executar, executando } = useAcao();
  const perguntas = useQuestionario();
  const termoDados = useTermo('matricula');
  const termoSaude = useTermo('saude');
  const [proprio, setProprio] = useState<boolean | null>(responsavel || pagina.ja_aluno ? false : null);
  const [etapa, setEtapa] = useState<Etapa>('aluno');
  const [a, setA] = useState<DadosAluno>(alunoVazio);
  const [r, setR] = useState<DadosResponsavel>(responsavel ?? { nome: pagina.ja_sou ?? conta.nome, telefone: '', cpf: '', parentesco: '' });
  const [unidade, setUnidade] = useState(pagina.unidades.length === 1 ? pagina.unidades[0].id : '');
  const [turma, setTurma] = useState<string | null>(null);
  const [saude, setSaude] = useState(saudeVazia);
  const [depois, setDepois] = useState(false);
  const [aceiteDados, setAceiteDados] = useState(false);
  const [aceiteSaude, setAceiteSaude] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [erro, setErro] = useState<string>();

  const nascimento = lerData(a.nascimento);
  const anos = nascimento && nascimento <= hojeIso() ? idade(nascimento) : null;
  const etapas: Etapa[] = proprio ? ['aluno', 'turma', 'saude', 'revisao'] : ['aluno', 'responsavel', 'turma', 'saude', 'revisao'];
  const passo = etapas.indexOf(etapa);
  const mudarA = (x: Partial<DadosAluno>) => setA({ ...a, ...x });
  const mudarR = (x: Partial<DadosResponsavel>) => setR({ ...r, ...x });
  const telefoneOk = (v: string, obrigatorio: boolean) => (v ? !telefoneValido(v) && 'Informe o telefone com DDD.' : obrigatorio && 'Informe o telefone com DDD.');
  const cpfOk = (v: string) => v !== '' && !cpfValido(v) && 'CPF inválido.';

  const errosA = {
    nome: a.nome.trim().length < 2 && 'Informe o nome completo.',
    nascimento: nascimento === null ? 'Use o formato dia/mês/ano.' : nascimento > hojeIso() ? 'Esta data está no futuro.' : proprio && anos !== null && anos < 18 && 'Para menores de 18 anos, quem faz a matrícula é o responsável.',
    telefone: telefoneOk(a.telefone, proprio === true),
    cpf: cpfOk(a.cpf),
    emergencia_telefone: telefoneOk(a.emergencia_telefone, false),
  };
  const errosR = {
    nome: !pagina.ja_sou && r.nome.trim().length < 2 && 'Informe seu nome.',
    telefone: !pagina.ja_sou && telefoneOk(r.telefone, true),
    cpf: !pagina.ja_sou && (cpfOk(r.cpf) || (r.cpf !== '' && r.cpf === a.cpf && 'Este CPF é igual ao do aluno.')),
    parentesco: r.parentesco.trim().length < 2 && 'Escolha ou escreva o parentesco.',
  };
  const temSaude = !depois;
  const faltaSaude = temSaude && (!respondeuTudo(saude, perguntas.data ?? []) || !aceiteSaude);
  const pendente: Record<Etapa, boolean> = {
    aluno: proprio === null || Object.values(errosA).some(Boolean),
    responsavel: Object.values(errosR).some(Boolean),
    turma: !unidade,
    saude: faltaSaude,
    revisao: !aceiteDados,
  };
  const ver = (e: unknown) => (tentou && typeof e === 'string' ? e : undefined);

  const avancar = () => {
    if (pendente[etapa]) {
      setTentou(true);
      return;
    }
    setTentou(false);
    setErro(undefined);
    setEtapa(etapas[passo + 1]);
  };
  const voltar = () => {
    setTentou(false);
    setErro(undefined);
    setEtapa(etapas[passo - 1]);
  };
  const enviar = async () => {
    setTentou(true);
    if (pendente.revisao || !termoDados.data || (temSaude && !termoSaude.data)) return;
    setErro(undefined);
    const ok = await executar(
      () =>
        chamar('enviar_matricula', {
          p_codigo: codigo,
          p_dados: {
            proprio,
            aluno: { ...a, nascimento },
            responsavel: proprio ? undefined : pagina.ja_sou ? { parentesco: r.parentesco } : r,
            unidade_id: unidade,
            turma_id: turma,
            saude: temSaude ? enviarSaude(saude, perguntas.data!) : null,
            termo_matricula: termoDados.data!.id,
            termo_saude: temSaude ? termoSaude.data!.id : null,
          },
        }),
      { aoErro: setErro },
    );
    if (ok) aoEnviar(a.nome.trim(), proprio ? undefined : r);
  };

  const turmas = pagina.turmas.filter((t) => t.unidade_id === unidade);
  const cabem = turmas.filter((t) => anos === null || cabeNaIdade(t, anos));
  const escolhida = pagina.turmas.find((t) => t.id === turma);

  return (
    <>
      <View style={{ gap: espaco.xs }}>
        <Texto variante="rotulo" cor="textoSuave" role="status">
          Passo {passo + 1} de {etapas.length}: {titulos[etapa]}
        </Texto>
        <Progresso valor={(passo + 1) / etapas.length} rotulo="Andamento da matrícula" />
      </View>

      {etapa === 'aluno' && (
        <>
          {!pagina.ja_aluno && (
            <View style={{ gap: espaco.xs }}>
              <Texto variante="rotulo">A matrícula é para quem?</Texto>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
                <Filtro
                  titulo="Para mim"
                  ativo={proprio === true}
                  aoMudar={() => {
                    setProprio(true);
                    if (!a.nome) mudarA({ nome: pagina.ja_sou ?? conta.nome });
                  }}
                />
                <Filtro
                  titulo="Para meu filho ou dependente"
                  ativo={proprio === false}
                  aoMudar={() => {
                    setProprio(false);
                    if (a.nome === (pagina.ja_sou ?? conta.nome)) mudarA({ nome: '' });
                  }}
                />
              </View>
              {tentou && proprio === null && (
                <Texto variante="legenda" cor="perigo" role="alert">
                  Escolha uma opção.
                </Texto>
              )}
            </View>
          )}
          {proprio !== null && (
            <>
              <Campo rotulo={proprio ? 'Seu nome completo' : 'Nome completo do aluno'} valor={a.nome} aoMudar={(nome) => mudarA({ nome })} maxLength={120} erro={ver(errosA.nome)} />
              <Campo rotulo="Nascimento" valor={a.nascimento} aoMudar={(v) => mudarA({ nascimento: mascaraData(v) })} inputMode="numeric" placeholder="dd/mm/aaaa" ajuda={anos !== null ? `${anos} anos` : undefined} erro={ver(errosA.nascimento)} />
              <Campo rotulo={proprio ? 'Seu telefone' : 'Telefone do aluno (opcional)'} valor={a.telefone} aoMudar={(v) => mudarA({ telefone: mascaraTelefone(v) })} inputMode="tel" placeholder="(00) 00000-0000" erro={ver(errosA.telefone)} />
              <Campo rotulo={proprio ? 'Seu CPF (opcional)' : 'CPF do aluno (opcional)'} valor={a.cpf} aoMudar={(v) => mudarA({ cpf: mascaraCpf(v) })} inputMode="numeric" erro={ver(errosA.cpf)} />
              <Campo rotulo="Endereço (opcional)" valor={a.endereco} aoMudar={(endereco) => mudarA({ endereco })} maxLength={200} />
              <Campo rotulo="Contato de emergência (opcional)" valor={a.emergencia_nome} aoMudar={(emergencia_nome) => mudarA({ emergencia_nome })} maxLength={120} placeholder="Nome e relação com o aluno" />
              <Campo rotulo="Telefone de emergência (opcional)" valor={a.emergencia_telefone} aoMudar={(v) => mudarA({ emergencia_telefone: mascaraTelefone(v) })} inputMode="tel" erro={ver(errosA.emergencia_telefone)} />
            </>
          )}
        </>
      )}

      {etapa === 'responsavel' && (
        <>
          <Texto cor="textoSuave">{pagina.ja_sou ? `${pagina.ja_sou}, seu cadastro já existe nesta academia. Só diga o que você é do aluno.` : 'Você é o responsável: recebe os avisos e cuida da matrícula.'}</Texto>
          <View style={{ gap: espaco.xs }}>
            <Texto variante="rotulo">O que você é de {a.nome.trim().split(' ')[0]}?</Texto>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
              {PARENTESCOS.map((p) => (
                <Filtro key={p} titulo={p} ativo={r.parentesco === p} aoMudar={(v) => mudarR({ parentesco: v ? p : '' })} />
              ))}
            </View>
            <Campo rotulo="Parentesco" valor={r.parentesco} aoMudar={(parentesco) => mudarR({ parentesco })} maxLength={40} erro={ver(errosR.parentesco)} />
          </View>
          {!pagina.ja_sou && (
            <>
              <Campo rotulo="Seu nome completo" valor={r.nome} aoMudar={(nome) => mudarR({ nome })} maxLength={120} erro={ver(errosR.nome)} />
              <Campo rotulo="Seu telefone" valor={r.telefone} aoMudar={(v) => mudarR({ telefone: mascaraTelefone(v) })} inputMode="tel" placeholder="(00) 00000-0000" erro={ver(errosR.telefone)} />
              <Campo rotulo="Seu CPF (opcional)" valor={r.cpf} aoMudar={(v) => mudarR({ cpf: mascaraCpf(v) })} inputMode="numeric" erro={ver(errosR.cpf)} />
            </>
          )}
        </>
      )}

      {etapa === 'turma' && (
        <>
          {pagina.unidades.length > 1 && (
            <Secao titulo="Onde">
              <View role="radiogroup" aria-label="Unidade">
                <Cartao semPreenchimento>
                  {pagina.unidades.map((u, i) => (
                    <Item
                      key={u.id}
                      titulo={u.nome}
                      detalhe={u.endereco ?? undefined}
                      marcado={unidade === u.id}
                      aoTocar={() => {
                        setUnidade(u.id);
                        setTurma(null);
                      }}
                      ultimo={i === pagina.unidades.length - 1}
                    />
                  ))}
                </Cartao>
              </View>
              {tentou && !unidade && (
                <Texto variante="legenda" cor="perigo" role="alert">
                  Escolha uma unidade.
                </Texto>
              )}
            </Secao>
          )}
          {unidade !== '' && (
            <Secao titulo="Turma de interesse" texto="A academia confirma a turma ao aprovar. Se preferir, deixe para combinar depois.">
              <View role="radiogroup" aria-label="Turma de interesse">
                <Cartao semPreenchimento>
                  <Item titulo="Combinar depois" marcado={turma === null} aoTocar={() => setTurma(null)} ultimo={cabem.length === 0} />
                  {cabem.map((t, i) => (
                    <Item key={t.id} titulo={t.nome} detalhe={[resumoHorarios(t.horarios), faixaDeIdade(t)].filter(Boolean).join('. ')} marcado={turma === t.id} aoTocar={() => setTurma(t.id)} ultimo={i === cabem.length - 1} />
                  ))}
                </Cartao>
              </View>
              {cabem.length < turmas.length && anos !== null && (
                <Texto variante="legenda" cor="textoSuave">
                  Mostrando as turmas para {anos} anos.
                </Texto>
              )}
            </Secao>
          )}
        </>
      )}

      {etapa === 'saude' && (
        <Consulta consulta={perguntas}>
          {(p) => (
            <>
              <Texto cor="textoSuave">
                {proprio ? 'Responda sobre você.' : `Responda sobre ${a.nome.trim().split(' ')[0]}.`} São {p.length} perguntas, e ajudam a treinar com segurança.
              </Texto>
              <Interruptor titulo="Prefiro responder depois" descricao="Você pode responder dentro do sistema, após a aprovação" ligado={depois} aoMudar={setDepois} />
              {!depois && (
                <>
                  <PerguntasSaude perguntas={p} dados={saude} aoMudar={setSaude} mostrarErros={tentou} />
                  {termoSaude.data && (
                    <Autorizar termo={termoSaude.data} titulo="Autorizo guardar estas respostas" ligado={aceiteSaude} aoMudar={setAceiteSaude} erro={tentou && !aceiteSaude ? 'Autorize, ou escolha responder depois.' : undefined} />
                  )}
                </>
              )}
            </>
          )}
        </Consulta>
      )}

      {etapa === 'revisao' && (
        <>
          <Cartao>
            <View>
              <Texto variante="destaque">{a.nome.trim()}</Texto>
              <Texto cor="textoSuave">
                {nascimento ? mostrarData(nascimento) : ''}, {anos} anos
              </Texto>
            </View>
            {!proprio && (
              <Texto>
                Responsável: {pagina.ja_sou ?? r.nome.trim()} ({r.parentesco})
              </Texto>
            )}
            <Texto>Unidade: {pagina.unidades.find((u) => u.id === unidade)?.nome}</Texto>
            <Texto>Turma: {escolhida ? `${escolhida.nome}, ${resumoHorarios(escolhida.horarios)}` : 'combinar depois'}</Texto>
            <Texto>Saúde: {depois ? 'responder depois' : 'respondida'}</Texto>
          </Cartao>
          {termoDados.data ? (
            <Autorizar
              termo={termoDados.data}
              titulo="Autorizo o uso destes dados na matrícula"
              descricao={proprio ? undefined : `Sou responsável legal por ${a.nome.trim()}`}
              ligado={aceiteDados}
              aoMudar={setAceiteDados}
              erro={tentou && !aceiteDados ? 'Sem esta autorização não é possível enviar.' : undefined}
            />
          ) : (
            <CarregandoLista linhas={1} />
          )}
        </>
      )}

      {(erro || (tentou && pendente[etapa])) && (
        <Texto cor="perigo" role="alert">
          {erro ?? (etapa === 'revisao' ? 'Para enviar, autorize o uso dos dados.' : 'Confira o que falta acima.')}
        </Texto>
      )}
      <View style={{ gap: espaco.xs }}>
        {etapa === 'revisao' ? <Botao titulo="Enviar matrícula" largo carregando={executando} aoTocar={() => void enviar()} /> : <Botao titulo="Continuar" largo aoTocar={avancar} />}
        {passo > 0 && <Botao titulo="Voltar um passo" variante="secundario" largo aoTocar={voltar} />}
      </View>
    </>
  );
}
