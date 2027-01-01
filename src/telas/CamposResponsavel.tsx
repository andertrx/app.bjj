import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { useBuscaResponsavel, type Responsavel } from '@/dados/alunos';
import { cpfValido, emailValido, mascaraCpf, mascaraTelefone, telefoneValido } from '@/dados/validar';
import { espaco } from '@/tema/tokens';
import { Cartao, Item } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Filtro, Interruptor } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';
import { useEspera } from '@/ui/useEspera';

export type DadosResponsavel = { existente: { id: string; nome: string } | null; nome: string; parentesco: string; financeiro: boolean; telefone: string; email: string; cpf: string };

export const responsavelVazio: DadosResponsavel = { existente: null, nome: '', parentesco: '', financeiro: true, telefone: '', email: '', cpf: '' };

export const deResponsavel = (r: Responsavel): DadosResponsavel => ({
  existente: null,
  nome: r.nome,
  parentesco: r.parentesco,
  financeiro: r.financeiro,
  telefone: mascaraTelefone(r.privado?.telefone ?? ''),
  email: r.privado?.email ?? '',
  cpf: mascaraCpf(r.privado?.cpf ?? ''),
});

export type ErrosResponsavel = Partial<Record<'nome' | 'parentesco' | 'telefone' | 'email' | 'cpf', string>>;
/** `comContato`: os campos de contato estão na tela. Pessoa nova precisa de telefone. */
export function conferirResponsavel(d: DadosResponsavel, comContato = true): ErrosResponsavel {
  const e: ErrosResponsavel = {};
  if (d.parentesco.trim().length < 2) e.parentesco = 'Escolha ou escreva o parentesco.';
  if (d.existente) return e;
  if (d.nome.trim().length < 2) e.nome = 'Informe o nome.';
  if (!comContato) return e;
  if (!telefoneValido(d.telefone)) e.telefone = 'Informe o telefone com DDD.';
  if (d.email.trim() && !emailValido(d.email)) e.email = 'E-mail inválido.';
  if (d.cpf && !cpfValido(d.cpf)) e.cpf = 'CPF inválido.';
  return e;
}

export const enviarResponsavel = (d: DadosResponsavel, comContato = true) => ({
  parentesco: d.parentesco,
  financeiro: d.financeiro,
  ...(d.existente ? { id: d.existente.id } : { nome: d.nome, ...(comContato ? { telefone: d.telefone, email: d.email, cpf: d.cpf } : {}) }),
});

export const PARENTESCOS = ['Mãe', 'Pai', 'Avó', 'Avô', 'Tutor'];

export function CamposResponsavel({ dados, aoMudar, erros, editando, comContato = true }: { dados: DadosResponsavel; aoMudar: (d: DadosResponsavel) => void; erros: ErrosResponsavel; editando?: boolean; comContato?: boolean }) {
  const { academia } = useAcademia();
  const [busca, setBusca] = useState('');
  const achados = useBuscaResponsavel(academia.id, useEspera(busca));
  const mudar = (parte: Partial<DadosResponsavel>) => aoMudar({ ...dados, ...parte });

  return (
    <View style={{ gap: espaco.md }}>
      {!editando && !dados.existente && (
        <View style={{ gap: espaco.xs }}>
          <Campo tipo="busca" rotulo="Já cadastrado? Busque pelo nome" valor={busca} aoMudar={setBusca} />
          {busca.trim().length >= 2 && achados.data && (
            <Cartao semPreenchimento>
              {achados.data.length === 0 && (
                <View style={{ padding: espaco.md }}>
                  <Texto cor="textoSuave">Ninguém com esse nome. Preencha abaixo.</Texto>
                </View>
              )}
              {achados.data.map((p, i) => (
                <Item
                  key={p.id}
                  titulo={p.nome}
                  detalhe={p.detalhe}
                  aoTocar={() => {
                    setBusca('');
                    mudar({ existente: { id: p.id, nome: p.nome } });
                  }}
                  ultimo={i === achados.data.length - 1}
                />
              ))}
            </Cartao>
          )}
        </View>
      )}
      {dados.existente ? (
        <Cartao>
          <Texto variante="destaque">{dados.existente.nome}</Texto>
          <Botao titulo="Escolher outra pessoa" variante="discreto" aoTocar={() => mudar({ existente: null })} />
        </Cartao>
      ) : (
        <>
          <Campo rotulo="Nome do responsável" valor={dados.nome} aoMudar={(nome) => mudar({ nome })} maxLength={120} erro={erros.nome} />
          {comContato && (
            <>
              <Campo rotulo="Telefone do responsável" valor={dados.telefone} aoMudar={(v) => mudar({ telefone: mascaraTelefone(v) })} inputMode="tel" placeholder="(00) 00000-0000" erro={erros.telefone} />
              <Campo rotulo="E-mail do responsável (opcional)" valor={dados.email} aoMudar={(email) => mudar({ email })} inputMode="email" autoCapitalize="none" autoCorrect={false} maxLength={254} erro={erros.email} />
              <Campo rotulo="CPF do responsável (opcional)" valor={dados.cpf} aoMudar={(v) => mudar({ cpf: mascaraCpf(v) })} inputMode="numeric" erro={erros.cpf} />
            </>
          )}
        </>
      )}
      <View style={{ gap: espaco.xs }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
          {PARENTESCOS.map((p) => (
            <Filtro key={p} titulo={p} ativo={dados.parentesco === p} aoMudar={(v) => mudar({ parentesco: v ? p : '' })} />
          ))}
        </View>
        <Campo rotulo="Parentesco" valor={dados.parentesco} aoMudar={(parentesco) => mudar({ parentesco })} maxLength={40} erro={erros.parentesco} />
      </View>
      <Interruptor titulo="Responsável financeiro" descricao="Quem recebe as cobranças deste aluno" ligado={dados.financeiro} aoMudar={(financeiro) => mudar({ financeiro })} />
    </View>
  );
}
