import { comparar, csvLancamentos, htmlRecibo, htmlRelatorio, previsto, type Lancamento, type MesFinanceiro, type Recibo } from '@/dados/caixa';
import { descrever } from '@/dados/historico';

const comum = (s: string) => s.replace(/\u00a0/g, ' ');
const lanc = (x: Partial<Lancamento> = {}): Lancamento => ({ em: '2026-06-10', tipo: 'recebimento', descricao: 'Cobrança 1: Mensal', pessoa: 'Marta', forma: 'pix', valor: 15000, ...x });
const recibo = (x: Partial<Recibo> = {}): Recibo => ({ academia: 'Academia Teste', cidade: 'Recife', cnpj: null, demonstracao: false, numero: 7, pagador: 'Marta', valor: 15000, devolvido: 0, forma: 'pix', em: '2026-06-10', itens: [{ aluno: 'Caio', descricao: 'Mensal', referencia: '2026-06-01' }], ...x });
const mes = (x: Partial<MesFinanceiro> = {}): MesFinanceiro => ({ recebido: 0, encargos: 0, dispensado: 0, pagamentos: 0, devolvido: 0, despesas: 0, tarifas: 0, resultado: 0, cobrado: 0, nao_pago: 0, formas: [], categorias: [], ...x });

describe('planilha', () => {
  test('abre no Excel em português', () => expect(csvLancamentos([lanc(), lanc({ tipo: 'despesa', pessoa: null, forma: 'dinheiro', valor: -805 })])).toBe('\uFEFFData;Tipo;Descrição;Pessoa;Forma;Valor\r\n10/06/2026;Recebimento;Cobrança 1: Mensal;Marta;Pix;150,00\r\n10/06/2026;Despesa;Cobrança 1: Mensal;;Dinheiro;-8,05\r\n'));
  test('texto não vira fórmula nem quebra as colunas', () => {
    const t = csvLancamentos([lanc({ descricao: '=SOMA(A1)', pessoa: 'Ana; "Nina"\nLima' })]);
    expect(t).toContain(";'=SOMA(A1);");
    expect(t).toContain(';"Ana; ""Nina""\nLima";');
  });
});

describe('comparação e previsão', () => {
  test('compara com o mês anterior', () => {
    expect(comum(comparar(15000, 10000))).toBe('R$ 50,00 a mais que no mês anterior (50%)');
    expect(comum(comparar(5000, 10000))).toBe('R$ 50,00 a menos que no mês anterior (50%)');
    expect(comparar(0, 0)).toBe('Igual ao mês anterior');
  });
  test('sem base positiva, não mostra porcentagem', () => {
    expect(comparar(5000, 0)).not.toContain('%');
    expect(comparar(5000, -5000)).not.toContain('%');
    expect(comparar(-5000, 5000)).not.toContain('%');
  });
  test('soma o que aconteceu e o que vence', () => expect(previsto([{ de: '', ate: '', entrou: 100, saiu: 30, a_entrar: 50, a_sair: 80 }])).toBe(40));
});

describe('papéis', () => {
  test('o recibo mostra quem, quanto e de quê', () => {
    const h = comum(htmlRecibo(recibo({ devolvido: 1000 }), '12.345.678/0001-95'));
    for (const t of ['Marta', 'Caio', 'R$ 150,00', '10/06/2026', 'por pix', 'CNPJ', 'R$ 10,00 devolvidos', 'não é nota fiscal']) expect(h).toContain(t);
    expect(h).not.toContain('DEMONSTRAÇÃO');
    expect(htmlRecibo(recibo({ demonstracao: true }), null)).toContain('DEMONSTRAÇÃO');
  });
  test('nome com código não vira código', () => {
    const h = htmlRecibo(recibo({ pagador: '<img src=x onerror=alert(1)>' }), null);
    expect(h).not.toContain('<img');
  });
  test('o relatório junta categorias dos dois meses', () => {
    const h = htmlRelatorio('Academia', '2026-06-01', { mes: mes({ categorias: [{ nome: 'Aluguel', valor: 100 }] }), anterior: mes({ categorias: [{ nome: 'Luz', valor: 200 }] }), cnpj: null }, null);
    expect(h).toContain('Aluguel');
    expect(h).toContain('Luz');
  });
});

test('histórico de caixa e despesas em frases', () => {
  const r = (tabela: string, acao: string, depois: object) => comum(descrever({ id: 1, quem: 'Dora', tabela, acao, alvo: 'Luz', antes: null, depois, criado_em: '' } as unknown as Parameters<typeof descrever>[0], {}));
  expect(r('caixas', 'update', { valor: 4900, diferenca: -100 })).toBe('Fechou o caixa de Luz com R$ 49,00. Faltou R$ 1,00');
  expect(r('caixas', 'update', { valor: 4900, diferenca: 0 })).toContain('sem diferença');
  expect(r('despesas', 'update', { pago: true, valor: 100 })).toBe('Pagou Luz, R$ 1,00');
  expect(r('despesas', 'update', { pago: false, valor: 100 })).toBe('Desfez o pagamento de Luz, R$ 1,00');
  expect(r('despesas_fixas', 'delete', { valor: 100 })).toContain('Parou a despesa fixa');
});
