import { useQuery } from '@tanstack/react-query';

import { daEquipe, type Papel, type Permissao } from './acesso';
import { supabase } from './supabase';

export type Unidade = { id: string; nome: string; endereco: string | null; ativa: boolean };
export function useUnidades(academia: string) {
  return useQuery({
    queryKey: ['unidades', academia],
    queryFn: async () => {
      const { data, error } = await supabase.from('unidades').select('id, nome, endereco, ativa').eq('academia_id', academia).order('ativa', { ascending: false }).order('nome');
      if (error) throw error;
      return data as Unidade[];
    },
  });
}

export type Pessoa = {
  id: string;
  ativo: boolean;
  conta: { id: string; nome: string; email: string };
  papeis: Papel[];
  excecoes: { permissao: Permissao; permitido: boolean }[];
};
export type Convite = { id: string; email: string; papeis: Papel[]; expira_em: string };

export function useEquipe(academia: string, ligado = true) {
  return useQuery({
    queryKey: ['equipe', academia],
    enabled: ligado,
    queryFn: async () => {
      const [v, c] = await Promise.all([
        supabase.from('vinculos').select('id, ativo, conta:contas(id, nome, email), papeis:vinculo_papeis(papel), excecoes:vinculo_permissoes(permissao, permitido)').eq('academia_id', academia),
        supabase.from('convites').select('id, email, papeis, expira_em').eq('academia_id', academia).eq('situacao', 'pendente').gt('expira_em', new Date().toISOString()).order('criado_em', { ascending: false }),
      ]);
      if (v.error) throw v.error;
      if (c.error) throw c.error;
      type Linha = Omit<Pessoa, 'papeis'> & { papeis: { papel: Papel }[] };
      const pessoas = (v.data as unknown as Linha[])
        .map((p): Pessoa => ({ ...p, papeis: p.papeis.map((x) => x.papel) }))
        .filter((p) => daEquipe(p.papeis))
        .sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.conta.nome.localeCompare(b.conta.nome, 'pt-BR'));
      return { pessoas, convites: c.data as Convite[] };
    },
  });
}

export type ItemPermissao = { codigo: Permissao; area: string; titulo: string; descricao: string };
export type Padrao = { papel: Papel; permissao: Permissao; modo: 'sempre' | 'ligada' | 'desligada' };
export function usePermissoes(academia: string) {
  return useQuery({
    queryKey: ['permissoes', academia],
    queryFn: async () => {
      const [p, d, a] = await Promise.all([
        supabase.from('permissoes').select('codigo, area, titulo, descricao').order('ordem'),
        supabase.from('permissoes_padrao').select('papel, permissao, modo'),
        supabase.from('papel_permissoes').select('papel, permissao, permitido').eq('academia_id', academia),
      ]);
      const erro = p.error ?? d.error ?? a.error;
      if (erro) throw erro;
      const ajustes = a.data as { papel: Papel; permissao: Permissao; permitido: boolean }[];
      const padroes = d.data as Padrao[];
      return {
        catalogo: p.data as ItemPermissao[],
        padroes,
        /** O que o papel tem hoje nesta academia. */
        ligada: (papel: Papel, permissao: Permissao) =>
          ajustes.find((x) => x.papel === papel && x.permissao === permissao)?.permitido ?? padroes.find((x) => x.papel === papel && x.permissao === permissao)?.modo !== 'desligada',
      };
    },
  });
}
