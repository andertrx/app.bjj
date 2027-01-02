import { useQuery } from '@tanstack/react-query';

import { chamar } from './supabase';
import { mostrarData } from './validar';

export type Federacao = { id: string; sigla: string | null; nome: string; uf: string | null };
export type RegistroFederacao = {
  id: string;
  /** Nulo quando foi escrita à mão. */
  federacao: string | null;
  outra: string | null;
  sigla: string | null;
  nome: string;
  uf: string | null;
  numero: string | null;
  validade: string | null;
  prazo: 'vencido' | 'vencendo' | null;
  conferido_em: string | null;
};
export type Federacoes = { pode_editar: boolean; pode_conferir: boolean; registros: RegistroFederacao[]; /** Só as do esporte da academia. */ opcoes: Federacao[] };
export type DadosFederacao = { federacao: string | null; outra: string | null; numero: string | null; validade: string | null };

export const useFederacoes = (aluno: string) => useQuery({ queryKey: ['federacoes', aluno], queryFn: () => chamar<Federacoes>('ver_federacoes', { p_aluno: aluno }) });
export const salvarFederacao = (aluno: string, id: string | null, dados: DadosFederacao) => chamar<string>('salvar_federacao', { p_aluno: aluno, p_id: id, p_dados: dados });
export const removerFederacao = (id: string) => chamar<null>('remover_federacao', { p_id: id });
export const conferirFederacao = (id: string, numero: string, conferido: boolean) => chamar<null>('conferir_federacao', { p_id: id, p_numero: numero, p_conferido: conferido });

const estados: Record<string, string> = {
  AC: 'Acre', AL: 'Alagoas', AM: 'Amazonas', AP: 'Amapá', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MG: 'Minas Gerais', MS: 'Mato Grosso do Sul', MT: 'Mato Grosso', PA: 'Pará',
  PB: 'Paraíba', PE: 'Pernambuco', PI: 'Piauí', PR: 'Paraná', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RO: 'Rondônia', RR: 'Roraima', RS: 'Rio Grande do Sul', SC: 'Santa Catarina', SE: 'Sergipe', SP: 'São Paulo', TO: 'Tocantins',
};
const simples = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Acha pela sigla, pelo nome ou pelo estado, sem exigir acento nem hífen. */
export function filtrarFederacoes(lista: Federacao[], busca: string): Federacao[] {
  const partes = simples(busca).split(' ').filter(Boolean);
  return lista.filter((f) => {
    const texto = simples(`${f.sigla ?? ''} ${f.nome} ${f.uf ?? ''} ${f.uf ? estados[f.uf] : ''}`);
    return partes.every((p) => texto.includes(p));
  });
}
export const tituloFederacao = (f: Pick<Federacao, 'sigla' | 'nome'>) => f.sigla ?? f.nome;
/** O que vai embaixo da sigla: o nome inteiro; sem sigla, o estado. */
export const detalheFederacao = (f: Federacao) => (f.sigla ? f.nome : f.uf ? estados[f.uf] : undefined);
export function resumoRegistro(r: RegistroFederacao): string {
  const partes = [r.numero ? `Registro ${r.numero}` : 'Sem número ainda'];
  if (r.validade) partes.push(r.prazo === 'vencido' ? `venceu em ${mostrarData(r.validade)}` : `vale até ${mostrarData(r.validade)}`);
  return partes.join(', ');
}
