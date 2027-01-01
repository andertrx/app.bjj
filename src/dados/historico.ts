import { nomePapel, type Papel } from './acesso';

export type Registro = {
  id: number;
  quem: string;
  tabela: string;
  acao: 'insert' | 'update' | 'delete';
  alvo: string | null;
  antes: Record<string, unknown> | null;
  depois: Record<string, unknown> | null;
  criado_em: string;
};

const campos: Record<string, string> = { nome: 'nome', cidade: 'cidade', cnpj: 'CNPJ', cor: 'cor', logo: 'logo', endereco: 'endereço' };
const papel = (v: unknown) => nomePapel[v as Papel] ?? String(v);

/** Transforma o registro técnico em uma frase. `permissoes` traz os títulos do catálogo. */
export function descrever(r: Registro, permissoes: Record<string, string>): string {
  const novo = r.depois ?? {};
  const alvo = r.alvo ?? 'registro';
  const permissao = () => permissoes[String((r.depois ?? r.antes)?.permissao)] ?? 'permissão';
  const mudancas = () =>
    Object.keys(novo)
      .filter((k) => campos[k])
      .map((k) => (k === 'logo' ? 'logo' : `${campos[k]} de "${r.antes?.[k] ?? 'vazio'}" para "${novo[k] ?? 'vazio'}"`))
      .join(', ');

  switch (r.tabela) {
    case 'academias':
      if (r.acao === 'insert') return 'Criou a academia';
      if (novo.situacao) return `Mudou a situação da academia para ${novo.situacao}`;
      return `Alterou ${mudancas()}`;
    case 'unidades':
      if (r.acao === 'insert') return `Criou a unidade ${alvo}`;
      if ('ativa' in novo) return `${novo.ativa ? 'Reativou' : 'Desativou'} a unidade ${alvo}`;
      return `Na unidade ${alvo}, alterou ${mudancas()}`;
    case 'vinculos':
      if (r.acao === 'insert') return `${alvo} entrou na equipe`;
      if (r.acao === 'delete') return `${alvo} saiu da equipe`;
      return `${novo.ativo ? 'Devolveu' : 'Retirou'} o acesso de ${alvo}`;
    case 'vinculo_papeis':
      return r.acao === 'delete' ? `Retirou a função ${papel(r.antes?.papel)} de ${alvo}` : `Deu a função ${papel(novo.papel)} a ${alvo}`;
    case 'papel_permissoes':
      return `${novo.permitido ? 'Liberou' : 'Bloqueou'} "${permissao()}" para ${papel(alvo)}`;
    case 'vinculo_permissoes':
      return r.acao === 'delete' ? `Voltou "${permissao()}" ao padrão para ${alvo}` : `${novo.permitido ? 'Liberou' : 'Bloqueou'} "${permissao()}" só para ${alvo}`;
    case 'convites':
      if (r.acao === 'insert') return `Convidou ${alvo}`;
      return `${novo.situacao === 'aceito' ? 'Aceitou' : 'Cancelou'} o convite de ${alvo}`;
    default:
      return 'Fez uma alteração';
  }
}
