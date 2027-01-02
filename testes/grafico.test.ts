import { porMes, porSemana, semanaAtual, semanasDoFluxo, vazio } from '@/dados/evolucao';
import { curto, topoDoEixo } from '@/ui/Grafico';

test('o eixo termina em um número redondo, nunca abaixo do maior valor', () => {
  for (const v of [1, 3, 7, 25, 99, 100, 101, 2520, 440_00, 1_234_567]) expect(topoDoEixo(v)).toBeGreaterThanOrEqual(v);
  expect([topoDoEixo(25), topoDoEixo(252_000), topoDoEixo(1), topoDoEixo(0)]).toEqual([40, 400_000, 2, 1]);
});

test('números grandes ficam curtos no eixo', () => {
  expect([curto(0), curto(40), curto(2500), curto(1_200_000)]).toEqual(['0', '40', '2,5 mil', '1,2 mi']);
});

const semana = (de: string, ate: string, entrou = 0, a_entrar = 0) => ({ de, ate, entrou, saiu: 0, a_entrar, a_sair: 0 });
test('o fluxo vira colunas e começa na semana de hoje', () => {
  const s = [semana('2027-01-01', '2027-01-07', 500), semana('2027-01-08', '2027-01-14'), semana('2027-01-15', '2027-01-21', 0, 900)];
  expect(semanasDoFluxo(s)[2]).toEqual({ rotulo: '15 a 21', nome: 'Dias 15 a 21', valores: [0, 0], previstos: [900, 0] });
  expect([semanaAtual(s, '2027-01-10'), semanaAtual(s, '2027-03-01')]).toEqual([1, 2]);
});

test('sem nenhum valor, o gráfico avisa em vez de desenhar colunas vazias', () => {
  const m = [{ mes: '2027-01-01', n: 0 }];
  expect(vazio(porMes(m, (x) => [x.n]))).toBe(true);
  expect(vazio(semanasDoFluxo([semana('2027-01-01', '2027-01-07', 0, 1)]))).toBe(false);
  expect(porMes(m, (x) => [x.n])[0]).toMatchObject({ rotulo: 'Jan', nome: 'Janeiro de 2027' });
  expect(porSemana([{ de: '2026-12-28', total: 4 }])[0]).toEqual({ rotulo: '28/12', nome: 'Semana de 28/12 a 03/01', valores: [4] });
});
