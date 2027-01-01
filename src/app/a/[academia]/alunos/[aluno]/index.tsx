import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { nomeSituacao, useAluno, type Aluno, type Privado, type Responsavel, type SituacaoAluno } from '@/dados/alunos';
import { chamar } from '@/dados/supabase';
import { resumoHorarios, useTurmasDoAluno } from '@/dados/turmas';
import { useAcao } from '@/dados/useAcao';
import { idade, mascaraCpf, mascaraTelefone, mostrarData } from '@/dados/validar';
import { CamposResponsavel, conferirResponsavel, deResponsavel, enviarResponsavel, responsavelVazio } from '@/telas/CamposResponsavel';
import { espaco } from '@/tema/tokens';
import { Avatar, Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao, BotaoIcone } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { MessageCircle, Pencil, Phone, Plus, Trash2 } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Confirmacao, Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

const dia = (d: string) => new Date(d).toLocaleDateString('pt-BR');

function Linha({ rotulo, valor }: { rotulo: string; valor: string | null | undefined }) {
  if (!valor) return null;
  return (
    <View>
      <Texto variante="legenda" cor="textoSuave">
        {rotulo}
      </Texto>
      <Texto selectable>{valor}</Texto>
    </View>
  );
}

function Telefones({ numero, nome }: { numero: string; nome: string }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      <BotaoIcone icone={MessageCircle} rotulo={`WhatsApp de ${nome}`} aoTocar={() => void Linking.openURL(`https://wa.me/55${numero}`)} />
      <BotaoIcone icone={Phone} rotulo={`Ligar para ${nome}`} aoTocar={() => void Linking.openURL(`tel:+55${numero}`)} />
    </View>
  );
}

function Contato({ p, nome }: { p: Privado | null; nome: string }) {
  if (!p) return <Texto cor="textoSuave">Você não tem permissão para ver contato e documentos.</Texto>;
  if (!Object.values(p).some(Boolean)) return <Texto cor="textoSuave">Nenhum contato informado.</Texto>;
  return (
    <>
      {p.telefone && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Linha rotulo="Telefone" valor={mascaraTelefone(p.telefone)} />
          <Telefones numero={p.telefone} nome={nome} />
        </View>
      )}
      <Linha rotulo="E-mail" valor={p.email} />
      <Linha rotulo="CPF" valor={p.cpf && mascaraCpf(p.cpf)} />
      <Linha rotulo="Endereço" valor={p.endereco} />
      {(p.emergencia_nome || p.emergencia_telefone) && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexShrink: 1 }}>
            <Linha rotulo="Emergência" valor={[p.emergencia_nome, p.emergencia_telefone && mascaraTelefone(p.emergencia_telefone)].filter(Boolean).join(', ')} />
          </View>
          {p.emergencia_telefone && <Telefones numero={p.emergencia_telefone} nome="contato de emergência" />}
        </View>
      )}
    </>
  );
}

function FichaResponsavel({ aluno, responsavel, aoFechar }: { aluno: Aluno; responsavel: Responsavel | null; aoFechar: () => void }) {
  const { pode } = useAcademia();
  const { executar, executando } = useAcao();
  const [dados, setDados] = useState(responsavel ? deResponsavel(responsavel) : { ...responsavelVazio, financeiro: aluno.responsaveis.length === 0 });
  const [tentou, setTentou] = useState(false);
  const [erro, setErro] = useState<string>();
  const [retirar, setRetirar] = useState(false);
  const comContato = !responsavel || pode('alunos.contato');
  const erros = conferirResponsavel(dados, comContato);

  const salvar = async () => {
    setTentou(true);
    if (Object.keys(erros).length > 0) return;
    setErro(undefined);
    const { id, ...envio } = { id: undefined, ...enviarResponsavel(dados, comContato) };
    const ok = await executar(() => chamar('salvar_responsavel', { p_aluno: aluno.id, p_responsavel: responsavel?.id ?? id ?? null, p_dados: envio }), {
      sucesso: 'Responsável salvo.',
      aoErro: setErro,
    });
    if (ok) aoFechar();
  };
  return (
    <>
      <CamposResponsavel dados={dados} aoMudar={setDados} erros={tentou ? erros : {}} editando={responsavel !== null} comContato={comContato} />
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <Botao titulo="Salvar responsável" largo carregando={executando} aoTocar={() => void salvar()} />
      {responsavel && <Botao titulo="Retirar responsável" variante="discreto" largo aoTocar={() => setRetirar(true)} />}
      <Confirmacao
        aberta={retirar}
        titulo={`Retirar ${responsavel?.nome ?? ''}?`}
        texto="A pessoa deixa de ser responsável por este aluno. Se não cuidar de mais ninguém, os dados dela são apagados."
        acao="Retirar"
        aoFechar={() => setRetirar(false)}
        aoConfirmar={() => {
          setRetirar(false);
          void executar(() => chamar('remover_responsavel', { p_aluno: aluno.id, p_responsavel: responsavel?.id }), { sucesso: 'Responsável retirado.', aoErro: setErro }).then((ok) => ok && aoFechar());
        }}
      />
    </>
  );
}

const acaoPara: Record<SituacaoAluno, string> = { ativo: 'Reativar matrícula', trancado: 'Trancar matrícula', inativo: 'Inativar aluno' };
const efeito: Record<SituacaoAluno, string> = {
  ativo: 'O aluno volta a aparecer entre os ativos. Inclua de novo nas turmas.',
  trancado: 'Pausa temporária. O aluno sai das turmas e reservas, e a vaga fica livre. O cadastro e o histórico continuam guardados.',
  inativo: 'Para quem saiu da academia. O aluno sai das turmas e reservas. O cadastro e o histórico continuam guardados, e dá para reativar.',
};

function MudarSituacao({ aluno, para, aoFechar }: { aluno: Aluno; para: SituacaoAluno; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const [motivo, setMotivo] = useState('');
  const mudar = (s: SituacaoAluno, m: string | null) => chamar('mudar_situacao_aluno', { p_aluno: aluno.id, p_situacao: s, p_motivo: m });
  return (
    <>
      <Texto>{efeito[para]}</Texto>
      <Campo rotulo="Motivo (opcional)" valor={motivo} aoMudar={setMotivo} maxLength={300} ajuda="Ajuda a entender por que os alunos saem." />
      <Botao
        titulo={acaoPara[para]}
        variante={para === 'inativo' ? 'perigo' : 'primario'}
        largo
        carregando={executando}
        aoTocar={() => void executar(() => mudar(para, motivo), { sucesso: `Situação: ${nomeSituacao[para].toLowerCase()}.` }).then((ok) => ok && aoFechar())}
      />
    </>
  );
}

function TurmasDoAluno({ aluno }: { aluno: Aluno }) {
  const router = useRouter();
  const { academia } = useAcademia();
  const turmas = useTurmasDoAluno(aluno.id);
  return (
    <Secao titulo="Turmas">
      <Cartao semPreenchimento>
        <Consulta consulta={turmas} linhas={1}>
          {(lista) =>
            lista.length === 0 ? (
              <View style={{ padding: espaco.md }}>
                <Texto cor="textoSuave">Ainda não está em nenhuma turma. Abra a turma para incluir o aluno.</Texto>
              </View>
            ) : (
              lista.map((t, i) => (
                <Item
                  key={t.id}
                  titulo={t.nome}
                  detalhe={`${resumoHorarios(t.horarios)}. Desde ${mostrarData(t.desde)}`}
                  fim={t.situacao === 'espera' ? <Selo titulo="Na espera" tom="alerta" /> : undefined}
                  aoTocar={() => router.push(`/a/${academia.id}/turmas/${t.id}` as Href)}
                  ultimo={i === lista.length - 1}
                />
              ))
            )
          }
        </Consulta>
      </Cartao>
    </Secao>
  );
}

type Aberta = { tipo: 'responsavel'; responsavel: Responsavel | null } | { tipo: 'situacao'; para: SituacaoAluno };

function Ficha({ aluno }: { aluno: Aluno }) {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const { executar, executando } = useAcao();
  const [aberta, setAberta] = useState<Aberta | null>(null);
  const [visivel, setVisivel] = useState(false);
  const [vez, setVez] = useState(0);
  const [nota, setNota] = useState('');
  const [apagar, setApagar] = useState<string | null>(null);
  const base = `/a/${academia.id}/alunos`;
  const abrir = (a: Aberta) => {
    setAberta(a);
    setVez(vez + 1);
    setVisivel(true);
  };
  const fechar = () => setVisivel(false);
  const titulo = aberta?.tipo === 'situacao' ? acaoPara[aberta.para] : aberta?.responsavel ? 'Editar responsável' : 'Novo responsável';

  return (
    <>
      <Cartao>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
          <Avatar nome={aluno.nome_social ?? aluno.nome} tamanho={64} />
          <View style={{ flex: 1, gap: espaco.xxs }}>
            <Texto>
              {idade(aluno.nascimento)} anos. Nascimento em {mostrarData(aluno.nascimento)}
            </Texto>
            <Texto cor="textoSuave">
              Matrícula {aluno.matricula}. {aluno.unidade}. Desde {mostrarData(aluno.inicio)}
            </Texto>
            {aluno.nome_social && <Texto cor="textoSuave">Nome de registro: {aluno.nome}</Texto>}
          </View>
        </View>
        <View style={{ flexDirection: 'row' }}>
          <Selo titulo={nomeSituacao[aluno.situacao]} tom={aluno.situacao === 'ativo' ? 'sucesso' : aluno.situacao === 'trancado' ? 'alerta' : 'neutro'} />
        </View>
      </Cartao>

      <Secao titulo="Contato">
        <Cartao>
          <Contato p={aluno.privado} nome={aluno.nome} />
        </Cartao>
      </Secao>

      <TurmasDoAluno aluno={aluno} />

      {(aluno.menor || aluno.responsaveis.length > 0 || pode('alunos.editar')) && (
        <Secao titulo="Responsáveis">
          {aluno.responsaveis.length > 0 && (
            <Cartao semPreenchimento>
              {aluno.responsaveis.map((r, i) => (
                <Item
                  key={r.id}
                  titulo={r.nome}
                  detalhe={`${r.parentesco}${r.financeiro ? '. Responsável financeiro' : ''}${r.privado?.telefone ? `. ${mascaraTelefone(r.privado.telefone)}` : ''}`}
                  fim={
                    <View style={{ flexDirection: 'row' }}>
                      {r.privado?.telefone && <BotaoIcone icone={MessageCircle} rotulo={`WhatsApp de ${r.nome}`} aoTocar={() => void Linking.openURL(`https://wa.me/55${r.privado?.telefone}`)} />}
                      {pode('alunos.editar') && <BotaoIcone icone={Pencil} rotulo={`Editar ${r.nome}`} aoTocar={() => abrir({ tipo: 'responsavel', responsavel: r })} />}
                    </View>
                  }
                  ultimo={i === aluno.responsaveis.length - 1}
                />
              ))}
            </Cartao>
          )}
          {pode('alunos.editar') && <Botao titulo="Incluir responsável" icone={Plus} variante="secundario" aoTocar={() => abrir({ tipo: 'responsavel', responsavel: null })} />}
        </Secao>
      )}

      {aluno.dependentes.length > 0 && (
        <Secao titulo="É responsável por">
          <Cartao semPreenchimento>
            {aluno.dependentes.map((x, i) => (
              <Item key={x.id} titulo={x.nome} inicio={<Avatar nome={x.nome} />} aoTocar={() => router.push(`${base}/${x.id}` as Href)} ultimo={i === aluno.dependentes.length - 1} />
            ))}
          </Cartao>
        </Secao>
      )}

      <Secao titulo="Observações internas" texto="Só a equipe vê. Não escreva aqui dados de saúde.">
        <Campo rotulo="Nova observação" valor={nota} aoMudar={setNota} maxLength={1000} />
        {nota.trim() !== '' && (
          <Botao titulo="Guardar observação" carregando={executando} aoTocar={() => void executar(() => chamar('anotar_aluno', { p_aluno: aluno.id, p_texto: nota }), { sucesso: 'Observação guardada.' }).then((ok) => ok && setNota(''))} />
        )}
        {aluno.observacoes.length > 0 && (
          <Cartao semPreenchimento>
            {aluno.observacoes.map((o, i) => (
              <Item key={o.id} titulo={o.texto} detalhe={`${o.autor}, ${dia(o.criado_em)}`} fim={o.pode_apagar ? <BotaoIcone icone={Trash2} rotulo="Apagar observação" aoTocar={() => setApagar(o.id)} /> : undefined} ultimo={i === aluno.observacoes.length - 1} />
            ))}
          </Cartao>
        )}
      </Secao>

      <Secao titulo="Matrícula">
        <Cartao semPreenchimento>
          {aluno.situacoes.map((s, i) => (
            <Item key={s.id} titulo={nomeSituacao[s.situacao]} detalhe={`${dia(s.criado_em)}, por ${s.por}${s.motivo ? `. ${s.motivo}` : ''}`} ultimo={i === aluno.situacoes.length - 1} />
          ))}
        </Cartao>
        {pode('alunos.situacao') && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
            {(['ativo', 'trancado', 'inativo'] as const)
              .filter((s) => s !== aluno.situacao && !(s === 'trancado' && aluno.situacao === 'inativo'))
              .map((s) => (
                <Botao key={s} titulo={acaoPara[s]} variante="secundario" aoTocar={() => abrir({ tipo: 'situacao', para: s })} />
              ))}
          </View>
        )}
      </Secao>

      <Folha aberta={visivel} titulo={titulo} aoFechar={fechar}>
        {aberta?.tipo === 'responsavel' && <FichaResponsavel key={vez} aluno={aluno} responsavel={aberta.responsavel} aoFechar={fechar} />}
        {aberta?.tipo === 'situacao' && <MudarSituacao key={vez} aluno={aluno} para={aberta.para} aoFechar={fechar} />}
      </Folha>
      <Confirmacao
        aberta={apagar !== null}
        titulo="Apagar observação?"
        texto="Ela some para toda a equipe. Não dá para desfazer."
        acao="Apagar"
        aoFechar={() => setApagar(null)}
        aoConfirmar={() => {
          const id = apagar;
          setApagar(null);
          void executar(() => chamar('apagar_anotacao', { p_anotacao: id }), { sucesso: 'Observação apagada.' });
        }}
      />
    </>
  );
}

export default function FichaAluno() {
  const router = useRouter();
  const { academia, pode, veAlunos } = useAcademia();
  const { aluno: id } = useLocalSearchParams<{ aluno: string }>();
  const aluno = useAluno(id);
  if (!veAlunos) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}`)} />;
  return (
    <Pagina
      titulo={aluno.data ? (aluno.data.nome_social ?? aluno.data.nome) : 'Aluno'}
      voltarPara={`/a/${academia.id}/alunos`}
      acao={pode('alunos.editar') && aluno.data ? <Botao titulo="Editar" icone={Pencil} variante="secundario" aoTocar={() => router.push(`/a/${academia.id}/alunos/${id}/editar` as Href)} /> : undefined}>
      <Consulta consulta={aluno}>{(a) => <Ficha key={a.id} aluno={a} />}</Consulta>
    </Pagina>
  );
}
