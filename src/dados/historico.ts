import { comPeca, type Esporte } from './esportes';
import { tipos } from './lembretes';
import { nomeForma, reais, type Forma } from './financeiro';
import { nomeColocacao, type Colocacao } from './eventos';
import { nomePapel, type Papel } from './acesso';
import { nomePendencia, type TipoPendencia } from './provedor';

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

const campos: Record<string, string> = { vagas: 'vagas', idade_min: 'idade mínima', idade_max: 'idade máxima', exige_reserva: 'modo de reserva', unidade_id: 'unidade', nome: 'nome', cidade: 'cidade', cnpj: 'CNPJ', telefone: 'telefone', cor: 'cor', logo: 'logo', endereco: 'endereço' };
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
  limite_semana: 'limite de treinos por semana',
};
const acaoSituacao: Record<string, string> = { ativo: 'Reativou', trancado: 'Trancou', inativo: 'Inativou' };
const regras: Record<string, string> = { abre_min: 'abertura do check-in', atraso_min: 'tolerância de atraso', atraso_bloqueia: 'check-in depois do atraso', exige_qr: 'QR obrigatório', confirmacao: 'confirmação da presença' };
const papel = (v: unknown) => nomePapel[v as Papel] ?? String(v);

/** Transforma o registro técnico em uma frase. `permissoes` traz os títulos do catálogo. */
export function descrever(r: Registro, permissoes: Record<string, string>, esporte?: Esporte): string {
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
      if (r.acao === 'insert') return `${alvo} passou a ter acesso`;
      if (r.acao === 'delete') return `${alvo} deixou de ter acesso`;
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
    case 'chamadas': {
      const aula = `a chamada de ${alvo} em ${String(novo.data).split('-').reverse().join('/')}, ${novo.hora}`;
      if (novo.encerrada === undefined) return `Corrigiu ${aula}, depois do dia. Presenças alteradas: ${novo.mudancas}`;
      return novo.encerrada ? `Encerrou ${aula}. Presentes: ${novo.presentes}` : `Reabriu ${aula}`;
    }
    case 'regras_presenca':
      return `Mudou as regras de presença: ${Object.keys(novo)
        .filter((k) => regras[k])
        .map((k) => regras[k])
        .join(', ')}`;
    case 'regras_lembrete': {
      const ligados = ((novo.ligados as string[] | undefined) ?? []).map((t) => tipos.find((x) => x.tipo === t)?.titulo.toLowerCase());
      return `Mudou os lembretes. ${ligados.length > 0 ? `Ligados: ${ligados.join(', ')}` : 'Todos desligados'}. Envios das ${novo.das}h às ${novo.ate}h`;
    }
    case 'eventos':
      if (r.acao === 'delete') return `Apagou o evento ${alvo}`;
      if (novo.cancelado) return `Cancelou o evento ${alvo}. Motivo: ${novo.motivo}`;
      return `${r.acao === 'insert' ? 'Criou' : 'Alterou'} o evento ${alvo}, dia ${novo.quando}, ${Number(novo.valor) ? reais(Number(novo.valor)) : 'de graça'}${novo.publicado ? '' : '. Está como rascunho'}`;
    case 'evento_inscricoes':
      return r.acao === 'delete' ? `Cancelou a inscrição de ${alvo} em ${novo.evento}` : `Inscreveu ${alvo} em ${novo.evento}${Number(novo.valor) ? `, ${reais(Number(novo.valor))}` : ''}${novo.app ? ', pelo app' : ''}`;
    case 'competicao_resultados':
      return r.acao === 'delete' ? `Apagou o resultado de ${alvo} em ${novo.evento}: ${novo.categoria}` : `${r.acao === 'insert' ? 'Registrou' : 'Corrigiu'} o resultado de ${alvo} em ${novo.evento}: ${nomeColocacao[novo.colocacao as Colocacao]}, ${novo.categoria}`;
    case 'videos':
      if (r.acao === 'delete') return `Apagou o vídeo ${alvo}`;
      return `${r.acao === 'insert' ? 'Cadastrou' : 'Alterou'} o vídeo ${alvo}. ${novo.publicado ? `Publicado para ${novo.para}` : 'Está como rascunho'}`;
    case 'lojas':
      return `${novo.aberta ? 'Deixou a loja aberta' : 'Deixou a loja fechada'} no app. Prazo para pagar: ${novo.prazo} ${Number(novo.prazo) === 1 ? 'dia' : 'dias'}`;
    case 'produtos':
      if (r.acao === 'insert') return `Cadastrou o produto ${alvo}, ${reais(Number(novo.preco))}`;
      return `${'ativo' in novo ? (novo.ativo ? 'Pôs à venda' : 'Tirou da loja') : 'Alterou'} ${alvo}${novo.preco ? `. Preço: de ${reais(Number(novo.preco_antes))} para ${reais(Number(novo.preco))}` : ''}`;
    case 'estoque_movimentos': {
      const q = Number(novo.quantidade);
      const n = `${Math.abs(q)} ${Math.abs(q) === 1 ? 'peça' : 'peças'}`;
      if (novo.tipo === 'entrada') return `Deu entrada de ${n} de ${alvo}`;
      return novo.tipo === 'perda' ? `Registrou perda de ${n} de ${alvo}` : `Acertou a contagem de ${alvo}: ${q > 0 ? 'mais' : 'menos'} ${n}`;
    }
    case 'pedidos': {
      const pedido = `o pedido ${alvo} da loja`;
      if (r.acao === 'insert') return `${novo.app ? 'Fez' : 'Vendeu no balcão'} ${pedido}, ${reais(Number(novo.valor))}`;
      if (r.acao === 'delete') return `Cancelou ${pedido}, ${reais(Number(novo.valor))}`;
      if (novo.troca) return `Trocou n${pedido}: ${novo.troca}${novo.de ? `, de ${novo.de}` : ''} para ${novo.para || 'único'}`;
      if (novo.situacao === 'devolvido') return `Registrou a devolução d${pedido}, ${novo.estoque ? 'com as peças de volta ao estoque' : 'sem voltar ao estoque'}`;
      return `${novo.situacao === 'pronto' ? 'Separou' : novo.situacao === 'entregue' ? 'Entregou' : 'Voltou para os novos'} ${pedido}`;
    }
    case 'regras_retencao':
      return `Mudou o aviso de alunos em risco: ${novo.dias} dias sem treinar e mensagens prontas`;
    case 'graduacoes': {
      const g = Number(novo.grau);
      const faixa = `${comPeca(esporte, 'faixa')} ${novo.faixa}${Number(novo.graus) === 0 ? '' : g === 0 ? '' : `, ${g} ${g === 1 ? 'grau' : 'graus'}`}`;
      const quando = String(novo.data).split('-').reverse().join('/');
      if (r.acao === 'delete') return `Anulou a graduação de ${alvo}: ${faixa}, de ${quando}`;
      return novo.tipo === 'inicial' ? `Informou a ${comPeca(esporte, 'faixa')} atual de ${alvo}: ${faixa}` : `Graduou ${alvo}: ${faixa}, em ${quando}${novo.fora ? '. Fora das exigências, com justificativa' : ''}`;
    }
    case 'caixas':
      if (r.acao === 'insert') return `${alvo} abriu o caixa com ${reais(Number(novo.valor))}`;
      return `Fechou o caixa de ${alvo} com ${reais(Number(novo.valor))}${Number(novo.diferenca) === 0 ? ', sem diferença' : `. ${Number(novo.diferenca) > 0 ? 'Sobrou' : 'Faltou'} ${reais(Math.abs(Number(novo.diferenca)))}`}`;
    case 'caixa_movimentos':
      return `${novo.tipo === 'retirada' ? 'Retirou do' : 'Reforçou o'} caixa: ${reais(Number(novo.valor))}`;
    case 'despesas':
      if (r.acao === 'insert') return `Lançou a despesa ${alvo}, ${reais(Number(novo.valor))}`;
      if (r.acao === 'delete') return `Excluiu a despesa ${alvo}, ${reais(Number(novo.valor))}`;
      if ('pago' in novo) return `${novo.pago ? 'Pagou' : 'Desfez o pagamento de'} ${alvo}, ${reais(Number(novo.valor))}`;
      return `Alterou a despesa ${alvo}, ${reais(Number(novo.valor))}`;
    case 'despesas_fixas':
      return `${r.acao === 'insert' ? 'Criou' : r.acao === 'delete' ? 'Parou' : 'Alterou'} a despesa fixa ${alvo}, ${reais(Number(novo.valor))}`;
    case 'planos':
    case 'descontos': {
      const o = r.tabela === 'planos' ? 'o plano' : 'o desconto';
      if (r.acao === 'insert') return `Criou ${o} ${alvo}`;
      return `${'ativo' in novo ? (novo.ativo ? 'Ligou' : 'Desligou') : 'Alterou'} ${o} ${alvo}${typeof novo.valor === 'number' && r.tabela === 'planos' ? `. Valor: ${reais(novo.valor)}` : ''}`;
    }
    case 'regras_cobranca':
      return 'Mudou as regras de cobrança';
    case 'contratos':
      if (r.acao === 'delete') return `Encerrou o plano de ${alvo}`;
      return `${r.acao === 'insert' ? 'Aplicou' : 'Mudou'} o plano de ${alvo}: ${novo.plano}, ${reais(Number(novo.valor))}${novo.valor_antes && novo.valor_antes !== novo.valor ? `. Antes: ${reais(Number(novo.valor_antes))}` : ''}`;
    case 'cobrancas':
      return r.acao === 'delete' ? `Cancelou a cobrança ${novo.numero} de ${alvo}, ${reais(Number(novo.valor))}` : `Criou uma cobrança para ${alvo}: ${novo.descricao}, ${reais(Number(novo.valor))}`;
    case 'pagamentos':
      return `${novo.asaas ? 'O Asaas confirmou o pagamento' : 'Recebeu'} de ${alvo}: ${reais(Number(novo.valor))} em ${nomeForma[novo.forma as Forma] ?? novo.forma}, cobrança ${novo.numero}${Number(novo.dispensado) > 0 ? `. Dispensou ${reais(Number(novo.dispensado))} de multa e juros` : ''}`;
    case 'estornos':
      return `${novo.tipo === 'engano' ? 'Desfez a baixa' : 'Devolveu'} de ${alvo}: ${reais(Number(novo.valor))}, cobrança ${novo.numero}`;
    case 'comprovantes':
      return `Recusou o comprovante de ${alvo}, cobrança ${novo.numero}`;
    case 'comunicados':
      if (r.acao === 'insert') return `Enviou o comunicado "${alvo}"`;
      if (r.acao === 'update') return `Agendou o comunicado "${alvo}" para ${new Date(String(novo.quando)).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })}`;
      return novo.agendado ? `Cancelou o comunicado agendado "${alvo}"` : `Retirou o comunicado "${alvo}"`;
    case 'contas_provedor':
      return `${r.acao === 'delete' ? 'Desligou' : 'Conectou'} a conta do Asaas${r.alvo ? ` de ${alvo}` : ''}${novo.ambiente === 'teste' ? ', no ambiente de teste' : ''}`;
    case 'cartoes_salvos':
      return `${alvo} ${r.acao === 'delete' ? 'retirou a autorização do' : 'autorizou o'} cartão automático`;
    case 'pendencias_provedor':
      return `Resolveu um aviso do Asaas: ${(nomePendencia[alvo as TipoPendencia] ?? 'pagamento').toLowerCase()}${novo.numero ? `, cobrança ${novo.numero}` : ''}`;
    case 'trilhas':
      if (r.acao !== 'update') return `${r.acao === 'insert' ? 'Criou' : 'Apagou'} a trilha de graduação ${alvo}`;
      return `${'conferida_em' in novo ? 'Conferiu' : 'Alterou'} a trilha de graduação ${alvo}`;
    case 'niveis':
      return `${r.acao === 'insert' ? 'Criou' : r.acao === 'delete' ? 'Apagou' : 'Alterou'} a ${comPeca(esporte, 'faixa')} ${alvo}`;
    case 'exigencias':
      return `Mudou as exigências da ${comPeca(esporte, 'faixa')} ${alvo}`;
    case 'feriados':
      return `${r.acao === 'delete' ? 'Retirou' : 'Marcou'} o feriado ${alvo}`;
    case 'matriculas':
      return r.acao === 'delete' ? 'Recusou um pedido de matrícula' : `Aprovou a matrícula de ${alvo}`;
    case 'links_matricula':
      return novo.trocou ? 'Trocou o link de matrícula' : `${novo.aberta ? 'Abriu' : 'Fechou'} as matrículas pelo link`;
    case 'esporte':
      return `Trocou o esporte da academia: ${novo.nome}`;
    case 'links_experimental':
      return novo.trocou ? 'Trocou o link da aula experimental' : `${novo.aberta ? 'Abriu' : 'Fechou'} o formulário de aula experimental`;
    case 'acessos_pessoa':
      return r.acao === 'delete' ? `Retirou o acesso de ${alvo}` : `Criou um convite de acesso para ${alvo}`;
    case 'aluno_saude':
      return r.acao === 'delete' ? `Apagou as respostas de saúde de ${alvo}` : `Respondeu o questionário de saúde de ${alvo}`;
    case 'registros_federacao':
      if (r.acao === 'update' && !['federacao_id', 'outra', 'numero', 'validade'].some((c) => (novo.campos as string[] | undefined)?.includes(c))) return `Mudou a conferência da federação de ${alvo}`;
      return `${r.acao === 'insert' ? 'Incluiu' : r.acao === 'delete' ? 'Retirou' : 'Alterou'} uma federação de ${alvo}`;
    case 'aluno_documentos':
      return `${r.acao === 'delete' ? 'Apagou' : 'Enviou'} um documento de ${alvo}`;
    case 'exclusoes':
      return 'Excluiu os dados pessoais de um aluno';
    case 'interessados':
      return 'Apagou um interessado';
    case 'contatos_cobranca':
      return 'Apagou um contato de cobrança que tinha registrado';
    case 'assinaturas':
      return novo.combinado === null ? 'Mudou o preço do sistema: segue a tabela' : novo.combinado === 0 ? 'Mudou o preço do sistema: isenta' : `Mudou o preço do sistema: ${reais(Number(novo.combinado))} por mês`;
    default:
      return 'Fez uma alteração';
  }
}
