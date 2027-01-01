import { dentroDoExigido, noGrupo, nomeDoPasso, oQueFalta, type AlunoGraduacao, type Nivel } from '@/dados/graduacao';
import { descrever } from '@/dados/historico';

const nivel = (id: string, nome = id): Nivel => ({ id, nome, cor: '#1f4fa3', corPonteira: '#17181a', corGrau: '#f3f1ea', grausMaximo: 4 });
type Proximo = Parameters<typeof nomeDoPasso>[0];
const grau = (x: Partial<Extract<Proximo, { tipo: 'grau' | 'faixa' }>> = {}): Proximo => ({ tipo: 'grau', faixa: nivel('azul'), grau: 3, apto: false, livre: false, progresso: 0.5, exige: { aulas: 30, meses: null, idade: null }, tem: { aulas: 15, idade: 20 }, libera_em: null, ...x });
const aluno = (proximo: Proximo | null): AlunoGraduacao => ({ id: 'a', nome: 'Ana', foto: null, nascimento: '2000-01-01', pode: true, pode_informar: true, informada: true, faixa: nivel('azul'), grau: 2, trilha: 't', trilha_nome: 'Adulto', desde: '2026-01-01', faixa_desde: '2025-01-01', proximo });
const HOJE = '2026-06-10';

describe('o que falta para a próxima graduação', () => {
  test('diz aulas, tempo e idade, só o que falta', () => {
    expect(oQueFalta(grau(), HOJE)).toEqual(['Faltam 15 aulas']);
    expect(oQueFalta(grau({ tem: { aulas: 29, idade: 20 } }), HOJE)).toEqual(['Falta 1 aula']);
    expect(oQueFalta(grau({ tipo: 'faixa', exige: { aulas: 10, meses: 24, idade: 18 }, tem: { aulas: 40, idade: 17 }, libera_em: '2026-09-01' }), HOJE)).toEqual(['Tempo mínimo em 01/09/2026', 'Idade mínima de 18 anos']);
  });
  test('apto, sem exigência ou mudança de trilha: não falta nada', () => {
    expect(oQueFalta(grau({ apto: true }), HOJE)).toEqual([]);
    expect(oQueFalta(grau({ livre: true }), HOJE)).toEqual([]);
    expect(oQueFalta({ tipo: 'trilha', opcoes: [], apto: true, livre: false, progresso: 1, tem: { idade: 16 } }, HOJE)).toEqual([]);
  });
  test('nomeia o passo', () => {
    expect(nomeDoPasso(grau())).toBe('3º grau');
    expect(nomeDoPasso(grau({ tipo: 'faixa', faixa: nivel('roxa'), grau: 0 }))).toBe('faixa roxa');
  });
});

describe('grupos da lista', () => {
  test('apto, quase lá, sem exigência e sem faixa ficam separados', () => {
    expect(noGrupo(aluno(grau({ apto: true, progresso: 1 })), 'aptos')).toBe(true);
    expect(noGrupo(aluno(grau({ apto: true, progresso: 1 })), 'perto')).toBe(false);
    expect(noGrupo(aluno(grau({ progresso: 0.8 })), 'perto')).toBe(true);
    expect(noGrupo(aluno(grau({ progresso: 0.5 })), 'perto')).toBe(false);
    expect(noGrupo(aluno(grau({ livre: true, progresso: null })), 'aptos')).toBe(false);
    expect(noGrupo({ ...aluno(null), informada: false } as unknown as AlunoGraduacao, 'sem')).toBe(true);
    expect(noGrupo({ ...aluno(null), informada: false } as unknown as AlunoGraduacao, 'todos')).toBe(false);
  });
});

describe('quando pedir justificativa', () => {
  test('só o próximo passo, com tudo cumprido, dispensa', () => {
    expect(dentroDoExigido(grau({ apto: true }), 'azul', 3)).toBe(true);
    expect(dentroDoExigido(grau(), 'azul', 3)).toBe(false);
    expect(dentroDoExigido(grau({ apto: true }), 'azul', 4)).toBe(false);
    expect(dentroDoExigido(grau({ apto: true }), 'roxa', 3)).toBe(false);
    expect(dentroDoExigido(null, 'azul', 1)).toBe(false);
  });
  test('mudança de trilha aceita só as opções, sem graus', () => {
    const p: Proximo = { tipo: 'trilha', opcoes: [nivel('azul')], apto: true, livre: false, progresso: 1, tem: { idade: 16 } };
    expect(dentroDoExigido(p, 'azul', 0)).toBe(true);
    expect(dentroDoExigido(p, 'azul', 1)).toBe(false);
    expect(dentroDoExigido(p, 'roxa', 0)).toBe(false);
  });
});

test('o histórico conta a graduação em uma frase', () => {
  const base = { id: 1, quem: 'Paulo', tabela: 'graduacoes', alvo: 'Davi', antes: null, criado_em: '' };
  const depois = { faixa: 'azul', grau: 1, graus: 4, tipo: 'promocao', data: '2026-06-10', fora: false };
  expect(descrever({ ...base, acao: 'insert', depois }, {})).toBe('Graduou Davi: faixa azul, 1 grau, em 10/06/2026');
  expect(descrever({ ...base, acao: 'insert', depois: { ...depois, grau: 0, fora: true } }, {})).toBe('Graduou Davi: faixa azul, em 10/06/2026. Fora das exigências, com justificativa');
  expect(descrever({ ...base, acao: 'delete', depois }, {})).toBe('Anulou a graduação de Davi: faixa azul, 1 grau, de 10/06/2026');
});
