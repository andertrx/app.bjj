import { useQuery } from '@tanstack/react-query';

import { comCopia } from './aparelho';
import type { Esporte, Sistema } from './esportes';
import { useSessao } from './Sessao';
import { sairDaConta } from './sair';
import { chamar, supabase } from './supabase';

export type Papel = 'dono' | 'gestor' | 'recepcao' | 'professor' | 'aluno' | 'responsavel';
export type Permissao = 'academia.editar' | 'unidades.gerenciar' | 'equipe.gerenciar' | 'permissoes.gerenciar' | 'auditoria.ver' | 'alunos.ver' | 'alunos.contato' | 'alunos.editar' | 'alunos.situacao' | 'turmas.gerenciar' | 'aulas.gerenciar' | 'reservas.gerenciar' | 'presenca.chamada' | 'presenca.corrigir' | 'saude.alerta' | 'saude.ver' | 'aulas.planejar' | 'graduacao.ver' | 'graduacao.registrar' | 'graduacao.anular' | 'graduacao.configurar' | 'financeiro.ver' | 'financeiro.planos' | 'financeiro.contratos' | 'cobrancas.ver' | 'cobrancas.receber' | 'cobrancas.cancelar' | 'cobrancas.estornar' | 'despesas.gerenciar' | 'caixa.operar' | 'provedor.conectar' | 'comunicados.enviar' | 'retencao.ver' | 'interessados.gerenciar' | 'loja.gerenciar' | 'loja.vender' | 'videos.publicar' | 'eventos.publicar';
export type Situacao = 'ativa' | 'suspensa' | 'encerrada';

export const nomePapel: Record<Papel, string> = {
  dono: 'Dono',
  gestor: 'Gestor',
  recepcao: 'Recepção',
  professor: 'Professor',
  aluno: 'Aluno',
  responsavel: 'Responsável',
};
export const descricaoPapel: Partial<Record<Papel, string>> = {
  dono: 'Acesso a tudo. Para graduar, marque também Professor',
  gestor: 'Cuida da academia, conforme as permissões',
  recepcao: 'Matrícula, presença e cobrança',
  professor: 'Turmas, chamada e graduação',
};
/** Tem alguma função na equipe? Aluno e responsável não contam. */
export const daEquipe = (p: Papel[]) => p.some((x) => x !== 'aluno' && x !== 'responsavel');
export const daFamilia = (p: Papel[]) => p.includes('aluno') || p.includes('responsavel');
export const listarPapeis = (p: Papel[]) => p.map((x) => nomePapel[x]).join(', ');

export type AcademiaAcesso = {
  id: string;
  nome: string;
  cidade: string;
  cor: string;
  logo: string | null;
  situacao: Situacao;
  /** Pode faltar numa cópia guardada no aparelho por uma versão antiga. */
  esporte?: Esporte;
  sistema?: Sistema | null;
  vinculo_id: string;
  papeis: Papel[];
  permissoes: Permissao[];
};
export type PedidoEnviado = { id: string; academia: string; nome: string; situacao: 'pendente' | 'recusado'; motivo: string | null; criado_em: string };
export type Acesso = { pedidos: PedidoEnviado[]; conta: { id: string; nome: string; email: string }; admin: boolean; termos_em_dia: boolean; academias: AcademiaAcesso[] };

/** Quem sou, onde entro e o que posso. A tela usa para mostrar; quem protege é o servidor. */
export function useAcesso() {
  const { usuario } = useSessao();
  return useQuery({
    queryKey: ['acesso', usuario],
    enabled: Boolean(usuario),
    queryFn: async () => {
      try {
        return await comCopia('acesso', () => chamar<Acesso>('meu_acesso'));
      } catch (e) {
        // Login guardado no aparelho, mas a conta não existe mais.
        if ((e as { code?: string }).code === '42501') await sairDaConta();
        throw e;
      }
    },
  });
}

/** Cada uma abre uma parte do Financeiro: basta ter uma para o menu aparecer. */
export const abreFinanceiro = (pode: (p: Permissao) => boolean) => (['cobrancas.ver', 'financeiro.ver', 'caixa.operar', 'despesas.gerenciar'] as const).some(pode);

/** Marca que a pessoa usou a academia hoje. A central conta quantas entraram, sem saber o que fizeram. */
export const useRegistrarAcesso = (academia: string, ligado: boolean) => useQuery({ queryKey: ['registrar-acesso', academia], enabled: ligado, staleTime: 60 * 60_000, queryFn: () => chamar<null>('registrar_acesso', { p_academia: academia }) });

export function urlLogo(caminho: string | null): string | null {
  return caminho ? supabase.storage.from('marca').getPublicUrl(caminho).data.publicUrl : null;
}
