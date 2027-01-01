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

const campos: Record<string, string> = { vagas: 'vagas', idade_min: 'idade mínima', idade_max: 'idade máxima', exige_reserva: 'modo de reserva', unidade_id: 'unidade', nome: 'nome', cidade: 'cidade', cnpj: 'CNPJ', cor: 'cor', logo: 'logo', endereco: 'endereço' };
const camposPessoa: Record<string, string> = {
  nome: 'nome',
  nome_social: 'nome social',
  nascimento: 'nascimento',
  cpf: 'CPF',
  telefone: 'telefone',
  email: 'e-mail',
  endereco: 'endereço',
  emergencia_nome: 'contato de emergência',
  emergencia_telefone: 'telefone de emergência',
  unidade_id: 'unidade',
  inicio: 'início',
};
const acaoSituacao: Record<string, string> = { ativo: 'Reativou', trancado: 'Trancou', inativo: 'Inativou' };
const papel = (v: unknown) => nomePapel[v as Papel] ?? String(v);

/** Transforma o registro técnico em uma frase. `permissoes` traz os títulos do catálogo. */
export function descrever(r: Registro, permissoes: Record<string, string>): string {
  const novo = r.depois ?? {};
  const alvo = r.alvo ?? 'registro';
  const permissao = () => permissoes[String((r.depois ?? r.antes)?.permissao)] ?? 'permissão';
  const mudancas = () =>
    Object.keys(novo)
      .filter((k) => campos[k])
      .map((k) => (k === 'logo' || k === 'unidade_id' || k === 'exige_reserva' ? campos[k] : `${campos[k]} de "${r.antes?.[k] ?? 'vazio'}" para "${novo[k] ?? 'vazio'}"`))
      .join(', ');

  // Dado pessoal não entra no histórico: só o nome do campo que mudou.
  const pessoais = () => ((novo.campos as string[] | undefined) ?? []).map((c) => camposPessoa[c] ?? 'dados').join(', ');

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
    case 'alunos':
      if (r.acao === 'insert') return `Cadastrou ${alvo}`;
      if (novo.situacao) return `${acaoSituacao[String(novo.situacao)]} a matrícula de ${alvo}`;
      return `Alterou de ${alvo}: ${pessoais()}`;
    case 'pessoas':
    case 'pessoa_privado':
      return `Alterou de ${alvo}: ${pessoais()}`;
    case 'responsabilidades':
      return `${r.acao === 'insert' ? 'Incluiu' : r.acao === 'delete' ? 'Retirou' : 'Alterou'} responsável de ${alvo}`;
    case 'turmas':
      if (r.acao === 'insert') return `Criou a turma ${alvo}`;
      if ('ativa' in novo) return `${novo.ativa ? 'Reativou' : 'Desativou'} a turma ${alvo}`;
      return `Na turma ${alvo}, alterou ${mudancas()}`;
    case 'turma_grade':
      return `Mudou horários ou professores da turma ${alvo}`;
    case 'turma_alunos':
      if (r.acao === 'delete') return `Retirou ${alvo} da turma ${novo.turma}`;
      return `${novo.situacao === 'espera' ? 'Colocou na espera' : 'Incluiu'} ${alvo} na turma ${novo.turma}`;
    case 'aulas': {
      const aula = `a aula de ${alvo} em ${String(novo.data).split('-').reverse().join('/')}, ${novo.hora}`;
      return novo.professor ? `Mudou o professor d${aula}` : `${novo.cancelada ? 'Cancelou' : 'Reabriu'} ${aula}`;
    }
    case 'feriados':
      return `${r.acao === 'delete' ? 'Retirou' : 'Marcou'} o feriado ${alvo}`;
    default:
      return 'Fez uma alteração';
  }
}
