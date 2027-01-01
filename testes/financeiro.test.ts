import { descrever } from '@/dados/historico';
import { lerDinheiro, lerPorcento, mascaraDinheiro, paraAvisar, proximoDia, quando, reais, total, type ResumoCobranca } from '@/dados/financeiro';

const comum = (s: string) => s.replace(/\u00a0/g, ' ');
const cobranca = (x: Partial<ResumoCobranca> = {}): ResumoCobranca => ({ id: 'c', numero: 1, pagador: 'Marta', vencimento: '2026-06-10', valor: 15000, multa: 0, juros: 0, situacao: 'aberta', alunos: ['Caio'], descricao: 'Mensal', comprovante: false, pago_em: null, ...x });

describe('dinheiro', () => {
  test('mostra centavos como reais', () => {
    expect([0, 5, 15000, 123456789, -250].map((n) => comum(reais(n)))).toEqual(['R$ 0,00', 'R$ 0,05', 'R$ 150,00', 'R$ 1.234.567,89', '-R$ 2,50']);
  });
  test('os dígitos entram pela direita e voltam iguais', () => {
    expect(mascaraDinheiro('15')).toBe('0,15');
    expect(mascaraDinheiro('0,150')).toBe('1,50');
    expect(mascaraDinheiro('')).toBe('');
    for (const n of [1, 99, 100, 15000, 1234567]) expect(lerDinheiro(mascaraDinheiro(`${n}`))).toBe(n);
  });
  test('porcentagem aceita vírgula e recusa texto', () => {
    expect([lerPorcento('2'), lerPorcento('0,33'), lerPorcento('1.5'), lerPorcento(''), lerPorcento('dois'), lerPorcento('1,234')]).toEqual([2, 0.33, 1.5, null, null, null]);
  });
});

describe('cobranças', () => {
  test('o total soma multa e juros', () => expect(total(cobranca({ multa: 300, juros: 50 }))).toBe(15350));
  test('diz quando vence, venceu ou foi paga', () => {
    expect(quando(cobranca())).toBe('Vence em 10/06/2026');
    expect(quando(cobranca({ situacao: 'atrasada' }))).toBe('Venceu em 10/06/2026');
    expect(quando(cobranca({ situacao: 'paga', pago_em: '2026-06-09' }))).toBe('Paga em 09/06/2026');
  });
  test('o primeiro vencimento nunca cai no passado', () => {
    expect(proximoDia(10, '2026-06-10')).toBe('2026-06-10');
    expect(proximoDia(10, '2026-06-11')).toBe('2026-07-10');
    expect(proximoDia(5, '2026-12-20')).toBe('2027-01-05');
  });
  test('avisa a família só do que está perto e sem comprovante', () => {
    const lista = [cobranca({ id: 'perto' }), cobranca({ id: 'longe', vencimento: '2026-06-30' }), cobranca({ id: 'enviado', comprovante: true }), cobranca({ id: 'paga', situacao: 'paga' }), cobranca({ id: 'velha', situacao: 'atrasada', vencimento: '2026-05-01' })];
    expect(paraAvisar(lista, '2026-06-05').map((c) => c.id)).toEqual(['perto', 'velha']);
  });
});

test('o histórico conta o financeiro em frases', () => {
  const r = (tabela: string, acao: 'insert' | 'update' | 'delete', depois: Record<string, unknown>) => comum(descrever({ id: 1, quem: 'Ana', tabela, acao, alvo: 'Marta', antes: null, depois, criado_em: '' }, {}));
  expect(r('pagamentos', 'insert', { numero: 7, valor: 15000, forma: 'dinheiro', dispensado: 200 })).toBe('Recebeu de Marta: R$ 150,00 em Dinheiro, cobrança 7. Dispensou R$ 2,00 de multa e juros');
  expect(r('contratos', 'update', { plano: 'Mensal', valor: 12000, valor_antes: 15000 })).toBe('Mudou o plano de Marta: Mensal, R$ 120,00. Antes: R$ 150,00');
  expect(r('estornos', 'insert', { numero: 7, valor: 500, tipo: 'devolucao' })).toBe('Devolveu de Marta: R$ 5,00, cobrança 7');
});
