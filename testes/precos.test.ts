import { conferirFaixas, faixaDe, nomeFaixa, pendencia, situacaoPreco, type AcademiaPreco } from '@/dados/precos';

const faixas = [{ de: 0, valor: 7900 }, { de: 50, valor: 11900 }, { de: 400, valor: 39700 }];
const a = (p: Partial<AcademiaPreco>): AcademiaPreco => ({ id: 'x', nome: 'Academia', alunos: 10, base: 10, em_teste: false, teste_ate: '2027-01-31', valor: 7900, conferido: 7900, combinado: null, subindo: null, ...p });
const limpo = (s: string | null) => s?.replace(/\u00a0/g, ' ');

test('nome de cada faixa', () => {
  expect(faixas.map((_, i) => nomeFaixa(faixas, i))).toEqual(['Até 49 alunos', '50 a 399 alunos', '400 alunos ou mais']);
  expect(nomeFaixa([{ de: 0, valor: 1 }], 0)).toBe('Qualquer quantidade');
  expect([0, 49, 50, 399, 400, 9000].map((n) => faixaDe(faixas, n))).toEqual([0, 0, 1, 1, 2, 2]);
});

test('só aparece para resolver quando a cobrança não bate com o preço', () => {
  expect(pendencia(a({}))).toBeNull();
  expect(pendencia(a({ em_teste: true, conferido: null }))).toBeNull();
  expect(pendencia(a({ valor: 0, conferido: null }))).toBeNull();
  expect(limpo(pendencia(a({ conferido: null })))).toBe('O teste acabou. Crie a cobrança de R$ 79,00 por mês');
  expect(limpo(pendencia(a({ valor: 11900 })))).toBe('Mude a cobrança de R$ 79,00 para R$ 119,00 por mês');
  expect(limpo(pendencia(a({ valor: 0 })))).toBe('Agora é isenta. Encerre a cobrança de R$ 79,00');
});

test('situação em uma frase', () => {
  expect(limpo(situacaoPreco(a({ em_teste: true })))).toBe('Grátis até 31/01/2027. Depois, R$ 79,00 por mês');
  expect(situacaoPreco(a({ valor: 0 }))).toBe('Isenta');
});

test('tabela com buraco, fora de ordem ou com preço caindo não é salva', () => {
  expect(conferirFaixas([{ de: '0', valor: 7900 }, { de: '50', valor: 11900 }])).toBeNull();
  expect(conferirFaixas([{ de: '0', valor: 7900 }, { de: '', valor: 11900 }])).toMatch(/quantos alunos/);
  expect(conferirFaixas([{ de: '0', valor: 7900 }, { de: '50', valor: 11900 }, { de: '50', valor: 12900 }])).toMatch(/mais alunos que a anterior/);
  expect(conferirFaixas([{ de: '0', valor: 7900 }, { de: '50', valor: 5000 }])).toMatch(/custar menos/);
});
