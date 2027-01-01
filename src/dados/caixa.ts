import { useQuery } from '@tanstack/react-query';

import { nomeForma, reais, type Forma } from './financeiro';
import { chamar } from './supabase';
import { mostrarData, nomeDoMes } from './validar';

export type ResumoCaixa = { id: string; operador: string; meu: boolean; unidade: string; aberto_em: string; abertura: number; fechado_em: string | null; esperado: number | null; contado: number | null; observacao: string | null; fechado_por: string | null };
export type Movimento = { id: string; tipo: 'recebimento' | 'estorno' | 'despesa' | 'reforco' | 'retirada'; valor: number; descricao: string; em: string };
export type Caixa = { aberto: (ResumoCaixa & { movimentos: Movimento[] }) | null; outros: ResumoCaixa[]; fechados: ResumoCaixa[] };
export type Despesa = { id: string; categoria: string; categoria_nome: string; fixa: string | null; descricao: string; valor: number; vencimento: string; pago_em: string | null; forma: Forma | null; anexo: string | null };
export type DespesaFixa = { id: string; categoria: string; descricao: string; valor: number; dia: number; ativa: boolean };
export type Categoria = { id: string; nome: string; ativa: boolean };
export type Despesas = { despesas: Despesa[]; fixas: DespesaFixa[]; categorias: Categoria[] };
export type Semana = { de: string; ate: string; entrou: number; saiu: number; a_entrar: number; a_sair: number };
export type Fluxo = { semanas: Semana[]; atrasado_entrar: number; atrasado_sair: number };
type Parte = { nome: string; valor: number };
export type MesFinanceiro = { recebido: number; encargos: number; dispensado: number; pagamentos: number; devolvido: number; despesas: number; tarifas: number; resultado: number; cobrado: number; nao_pago: number; formas: Parte[]; categorias: Parte[] };
export type Relatorio = { mes: MesFinanceiro; anterior: MesFinanceiro; cnpj: string | null };
export type Lancamento = { em: string; tipo: 'recebimento' | 'devolucao' | 'despesa' | 'tarifa'; descricao: string; pessoa: string | null; forma: Forma; valor: number };
export type Recibo = { academia: string; cidade: string; cnpj: string | null; demonstracao: boolean; numero: number; pagador: string; valor: number; devolvido: number; forma: Forma; em: string; itens: { aluno: string; descricao: string; referencia: string | null }[] };

export const useCaixa = (academia: string, ligado = true) => useQuery({ queryKey: ['caixa', academia], enabled: ligado, queryFn: () => chamar<Caixa>('ver_caixa', { p_academia: academia }) });
export const useMovimentos = (caixa: string) => useQuery({ queryKey: ['caixa-movimentos', caixa], queryFn: () => chamar<Movimento[]>('ver_movimentos_caixa', { p_caixa: caixa }) });
export const useDespesas = (academia: string, mes: string, ligado = true) => useQuery({ queryKey: ['despesas', academia, mes], enabled: ligado, queryFn: () => chamar<Despesas>('ver_despesas', { p_academia: academia, p_mes: mes }) });
export const useFluxo = (academia: string, mes: string, ligado = true) => useQuery({ queryKey: ['fluxo', academia, mes], enabled: ligado, queryFn: () => chamar<Fluxo>('ver_fluxo', { p_academia: academia, p_mes: mes }) });
export const useRelatorio = (academia: string, mes: string, ligado = true) => useQuery({ queryKey: ['relatorio', academia, mes], enabled: ligado, queryFn: () => chamar<Relatorio>('ver_relatorio', { p_academia: academia, p_mes: mes }) });

export const nomeMovimento: Record<Movimento['tipo'], string> = { recebimento: 'Recebimento', estorno: 'Estorno', despesa: 'Despesa', reforco: 'Reforço', retirada: 'Retirada' };
const nomeLancamento: Record<Lancamento['tipo'], string> = { recebimento: 'Recebimento', devolucao: 'Devolução', despesa: 'Despesa', tarifa: 'Tarifa' };

/** Compara com o mês anterior. Sem base de comparação, não inventa porcentagem. */
export function comparar(agora: number, antes: number): string {
  if (agora === antes) return 'Igual ao mês anterior';
  const dif = agora - antes;
  const pct = antes > 0 && agora >= 0 ? ` (${Math.round((Math.abs(dif) / antes) * 100)}%)` : '';
  return `${reais(Math.abs(dif))} a ${dif > 0 ? 'mais' : 'menos'} que no mês anterior${pct}`;
}
/** O resultado do mês se tudo o que vence entrar e sair. */
export const previsto = (semanas: Semana[]) => semanas.reduce((n, s) => n + s.entrou - s.saiu + s.a_entrar - s.a_sair, 0);

/** Texto que começa como fórmula seria executado pela planilha. */
const celula = (v: string) => {
  const seguro = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[";\n\r]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
};
const numero = (centavos: number) => `${centavos < 0 ? '-' : ''}${Math.floor(Math.abs(centavos) / 100)},${`${Math.abs(centavos) % 100}`.padStart(2, '0')}`;
/** Ponto e vírgula e vírgula decimal: abre certo no Excel em português. */
export function csvLancamentos(l: Lancamento[]): string {
  const linhas = l.map((x) => [mostrarData(x.em), nomeLancamento[x.tipo], celula(x.descricao), celula(x.pessoa ?? ''), nomeForma[x.forma], numero(x.valor)].join(';'));
  return `\uFEFF${['Data;Tipo;Descrição;Pessoa;Forma;Valor', ...linhas].join('\r\n')}\r\n`;
}

const html = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ESTILO = 'body{font:14px/1.5 system-ui,sans-serif;color:#17181a;max-width:680px;margin:0 auto;padding:24px}h1{font-size:24px;margin:0 0 4px}h2{font-size:16px;margin:24px 0 8px}p{margin:0 0 8px}small,.s{color:#55595e}table{width:100%;border-collapse:collapse}td,th{padding:6px 0;border-bottom:1px solid #d9dcdf;text-align:left;vertical-align:top}td:not(:first-child),th:not(:first-child){text-align:right;white-space:nowrap;padding-left:16px}.v{font-size:32px;font-weight:700;margin:16px 0}.d{border:2px solid;padding:8px;font-weight:700}@page{margin:16mm}';
const pagina = (titulo: string, corpo: string) => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${html(titulo)}</title><style>${ESTILO}</style></head><body>${corpo}</body></html>`;
const quem = (nome: string, cnpj: string | null) => `<p class="s">${html(nome)}${cnpj ? `. CNPJ ${html(cnpj)}` : ''}</p>`;

export function htmlRecibo(r: Recibo, cnpj: string | null): string {
  const itens = r.itens.map((i) => `<tr><td>${html(i.descricao)}${i.referencia ? `, ${nomeDoMes(i.referencia).toLowerCase()}` : ''}</td><td>${html(i.aluno)}</td></tr>`).join('');
  return pagina(
    `Recibo ${r.numero}`,
    `${r.demonstracao ? '<p class="d">DEMONSTRAÇÃO: sem valor</p>' : ''}<h1>Recibo</h1>${quem(r.academia, cnpj)}<p class="v">${reais(r.valor)}</p><p>Recebemos de <b>${html(r.pagador)}</b> o valor acima, em ${mostrarData(r.em)}, por ${nomeForma[r.forma].toLowerCase()}, referente a:</p><table>${itens}</table>${r.devolvido > 0 ? `<p>Já descontados ${reais(r.devolvido)} devolvidos.</p>` : ''}<p style="margin-top:24px">Cobrança ${r.numero}. ${html(r.cidade)}.</p><small>Este recibo não é nota fiscal.</small>`,
  );
}

export function htmlRelatorio(academia: string, mes: string, r: Relatorio, cnpj: string | null): string {
  const { mes: m, anterior: a } = r;
  const linha = (t: string, x: number, y: number) => `<tr><td>${html(t)}</td><td>${reais(x)}</td><td>${reais(y)}</td></tr>`;
  const partes = (t: string, x: Parte[], y: Parte[], nome: (s: string) => string) => {
    const nomes = [...new Set([...x, ...y].map((p) => p.nome))];
    const de = (l: Parte[], n: string) => l.find((p) => p.nome === n)?.valor ?? 0;
    return nomes.length === 0 ? '' : `<h2>${t}</h2><table><tr><th></th><th>No mês</th><th>Mês anterior</th></tr>${nomes.map((n) => linha(nome(n), de(x, n), de(y, n))).join('')}</table>`;
  };
  return pagina(
    `Relatório de ${nomeDoMes(mes)}`,
    `<h1>Relatório de ${nomeDoMes(mes).toLowerCase()}</h1>${quem(academia, cnpj)}<p class="v">${reais(m.resultado)}</p><p>Resultado: o que entrou menos devoluções, despesas pagas e tarifas do Asaas.</p><h2>Resumo</h2><table><tr><th></th><th>No mês</th><th>Mês anterior</th></tr>${linha('Recebido', m.recebido, a.recebido)}${linha('Devolvido', -m.devolvido, -a.devolvido)}${linha('Despesas pagas', -m.despesas, -a.despesas)}${m.tarifas + a.tarifas > 0 ? linha('Tarifas do Asaas', -m.tarifas, -a.tarifas) : ''}${linha('Resultado', m.resultado, a.resultado)}${linha('Cobranças com vencimento no mês', m.cobrado, a.cobrado)}${linha('Vencidas e não pagas', m.nao_pago, a.nao_pago)}${linha('Multa e juros recebidos', m.encargos, a.encargos)}${linha('Multa e juros dispensados', m.dispensado, a.dispensado)}</table>${partes('Recebido por forma', m.formas, a.formas, (n) => nomeForma[n as Forma])}${partes('Despesas por categoria', m.categorias, a.categorias, (n) => n)}<p class="s" style="margin-top:24px">Gerado em ${new Date().toLocaleString('pt-BR')}. Controle interno, não substitui a contabilidade.</p>`,
  );
}
