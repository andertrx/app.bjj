import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import type { Aluno } from '@/dados/alunos';
import type { Unidade } from '@/dados/consultas';
import type { Interessado } from '@/dados/interessados';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { cpfValido, emailValido, hojeIso, idade, lerData, mascaraCpf, mascaraData, mascaraTelefone, mostrarData, telefoneValido } from '@/dados/validar';
import { espaco } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Secao } from '@/ui/Pagina';
import { Filtro } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';
import { CamposResponsavel, conferirResponsavel, enviarResponsavel, responsavelVazio } from './CamposResponsavel';

export function FormularioAluno({ aluno, unidades, interessado }: { aluno?: Aluno; unidades: Unidade[]; interessado?: Interessado }) {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const { executar, executando } = useAcao();
  const [d, setD] = useState({
    nome: aluno?.nome ?? interessado?.nome ?? '',
    nome_social: aluno?.nome_social ?? '',
    nascimento: aluno ? mostrarData(aluno.nascimento) : '',
    inicio: mostrarData(aluno?.inicio ?? hojeIso()),
    unidade_id: aluno?.unidade_id ?? unidades.find((u) => u.ativa)?.id ?? '',
    telefone: mascaraTelefone(aluno?.privado?.telefone ?? interessado?.telefone ?? ''),
    email: aluno?.privado?.email ?? '',
    cpf: mascaraCpf(aluno?.privado?.cpf ?? ''),
    endereco: aluno?.privado?.endereco ?? '',
    emergencia_nome: aluno?.privado?.emergencia_nome ?? '',
    emergencia_telefone: mascaraTelefone(aluno?.privado?.emergencia_telefone ?? ''),
  });
  const [resp, setResp] = useState({ ...responsavelVazio, nome: interessado?.nome ?? '', telefone: mascaraTelefone(interessado?.telefone ?? '') });
  // Some da lista ao ser encerrado; o cadastro em andamento continua com quem começou.
  const [origem] = useState(interessado?.id);
  const [tentou, setTentou] = useState(false);
  const [erro, setErro] = useState<string>();
  const mudar = (parte: Partial<typeof d>) => setD({ ...d, ...parte });

  const nascimento = lerData(d.nascimento);
  const menor = nascimento !== null && idade(nascimento) < 18;
  const pedeResponsavel = !aluno && menor;
  // No cadastro novo todos preenchem; na edição, só quem pode ver.
  const comContato = !aluno || pode('alunos.contato');
  const escolhas = unidades.filter((u) => u.ativa || u.id === aluno?.unidade_id);

  const erros = {
    nome: d.nome.trim().length < 2 && 'Informe o nome completo.',
    nascimento: nascimento === null ? 'Use o formato dia/mês/ano.' : nascimento > hojeIso() && 'Esta data está no futuro.',
    inicio: lerData(d.inicio) === null && 'Use o formato dia/mês/ano.',
    telefone: comContato && (d.telefone ? !telefoneValido(d.telefone) && 'Informe o telefone com DDD.' : !aluno && nascimento !== null && !menor && 'Informe o telefone do aluno.'),
    email: d.email.trim() !== '' && !emailValido(d.email) && 'E-mail inválido.',
    cpf: d.cpf !== '' && !cpfValido(d.cpf) && 'CPF inválido.',
    emergencia_telefone: d.emergencia_telefone !== '' && !telefoneValido(d.emergencia_telefone) && 'Informe o telefone com DDD.',
  };
  const errosResp = pedeResponsavel ? conferirResponsavel(resp) : {};
  const ver = (k: keyof typeof erros) => (tentou && erros[k]) || undefined;

  const salvar = async () => {
    setTentou(true);
    if (Object.values(erros).some(Boolean) || Object.keys(errosResp).length > 0) return setErro('Confira os campos marcados acima.');
    setErro(undefined);
    const { telefone, email, cpf, endereco, emergencia_nome, emergencia_telefone, ...basico } = d;
    let id = '';
    const ok = await executar(
      async () => {
        id = await chamar<string>('salvar_aluno', {
          p_academia: academia.id,
          p_aluno: aluno?.id ?? null,
          p_dados: { ...basico, nascimento, inicio: lerData(d.inicio), ...(comContato ? { telefone, email, cpf, endereco, emergencia_nome, emergencia_telefone } : {}) },
          p_responsavel: pedeResponsavel ? enviarResponsavel(resp) : null,
        });
      },
      { sucesso: aluno ? 'Cadastro atualizado.' : 'Aluno cadastrado.', aoErro: setErro },
    );
    // Separado de propósito: se falhar aqui, o aluno já existe e não pode ser cadastrado duas vezes.
    if (ok && origem) await executar(() => chamar('encerrar_interessado', { p_interessado: origem, p_fim: 'aluno', p_aluno: id }));
    if (ok) router.replace((pode('alunos.ver') ? `/a/${academia.id}/alunos/${id}` : `/a/${academia.id}`) as Href);
  };

  return (
    <>
      <Campo rotulo="Nome completo" valor={d.nome} aoMudar={(nome) => mudar({ nome })} maxLength={120} erro={ver('nome')} />
      <Campo rotulo="Nascimento" valor={d.nascimento} aoMudar={(v) => mudar({ nascimento: mascaraData(v) })} inputMode="numeric" placeholder="dd/mm/aaaa" ajuda={nascimento && nascimento <= hojeIso() ? `${idade(nascimento)} anos` : undefined} erro={ver('nascimento')} />
      {escolhas.length > 1 && (
        <View style={{ gap: espaco.xs }}>
          <Texto variante="rotulo">Unidade</Texto>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
            {escolhas.map((u) => (
              <Filtro key={u.id} titulo={u.nome} ativo={d.unidade_id === u.id} aoMudar={() => mudar({ unidade_id: u.id })} />
            ))}
          </View>
        </View>
      )}
      <Campo rotulo="Início na academia" valor={d.inicio} aoMudar={(v) => mudar({ inicio: mascaraData(v) })} inputMode="numeric" placeholder="dd/mm/aaaa" erro={ver('inicio')} />

      {pedeResponsavel && (
        <Secao titulo="Responsável" texto="Obrigatório para menores de 18 anos. Depois dá para incluir outros.">
          <CamposResponsavel dados={resp} aoMudar={setResp} erros={tentou ? errosResp : {}} />
        </Secao>
      )}

      {comContato && (
        <Secao titulo={menor ? 'Contato do aluno (opcional)' : 'Contato'}>
          <Campo rotulo="Telefone" valor={d.telefone} aoMudar={(v) => mudar({ telefone: mascaraTelefone(v) })} inputMode="tel" placeholder="(00) 00000-0000" erro={ver('telefone')} />
          <Campo rotulo="E-mail (opcional)" valor={d.email} aoMudar={(email) => mudar({ email })} inputMode="email" autoCapitalize="none" autoCorrect={false} maxLength={254} erro={ver('email')} />
          <Campo rotulo="CPF (opcional)" valor={d.cpf} aoMudar={(v) => mudar({ cpf: mascaraCpf(v) })} inputMode="numeric" erro={ver('cpf')} />
          <Campo rotulo="Endereço (opcional)" valor={d.endereco} aoMudar={(endereco) => mudar({ endereco })} maxLength={200} />
          <Campo rotulo="Contato de emergência (opcional)" valor={d.emergencia_nome} aoMudar={(emergencia_nome) => mudar({ emergencia_nome })} maxLength={120} placeholder="Nome e relação com o aluno" />
          <Campo rotulo="Telefone de emergência (opcional)" valor={d.emergencia_telefone} aoMudar={(v) => mudar({ emergencia_telefone: mascaraTelefone(v) })} inputMode="tel" erro={ver('emergencia_telefone')} />
        </Secao>
      )}
      <Campo rotulo="Nome social (opcional)" valor={d.nome_social} aoMudar={(nome_social) => mudar({ nome_social })} maxLength={120} ajuda="Se preenchido, é o nome mostrado em todo o sistema." />

      {erro && (
        <Cartao>
          <Texto cor="perigo" role="alert">
            {erro}
          </Texto>
        </Cartao>
      )}
      <Botao titulo={aluno ? 'Salvar' : 'Cadastrar aluno'} largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}
