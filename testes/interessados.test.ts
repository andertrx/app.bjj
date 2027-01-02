import { explicarOrigem, montarConvite, qualMensagem, quandoAula, situacaoInteressado, type Interessado, type Mensagens } from '@/dados/interessados';

const i: Interessado = { id: 'i', nome: 'Rui Lima', telefone: '81999990000', origem: 'google', observacao: null, experimental_em: null, experimental_hora: null, veio: null, falar_em: null, contatado_em: null, criado_em: '', hoje: false, falar: true, turma_id: null, turma: null, mudou: false };
const hoje = '2027-01-10';
const m: Mensagens = { interessado: 'Oi, {nome}, da {academia}. {outro}', experimental_lembrete: 'Aula {quando}', experimental_depois: 'Gostou?', experimental_faltou: 'Faltou' };

test('situação de cada momento', () => {
  expect(situacaoInteressado(i, hoje)).toBe('Ninguém falou ainda');
  expect(situacaoInteressado({ ...i, contatado_em: 'x' }, hoje)).toBe('Hora de falar de novo');
  expect(situacaoInteressado({ ...i, falar: false, falar_em: '2027-01-12' }, hoje)).toBe('Falar em 12/01');
  expect(situacaoInteressado({ ...i, falar: false, experimental_em: '2027-01-12', experimental_hora: '19:00' }, hoje)).toBe('Experimental dia 12/01 às 19:00');
  expect(situacaoInteressado({ ...i, hoje: true, experimental_em: hoje }, hoje)).toBe('Experimental hoje');
  expect(situacaoInteressado({ ...i, hoje: true, experimental_em: hoje, experimental_hora: '19:00', turma: 'Adulto' }, hoje)).toBe('Experimental hoje às 19:00, Adulto');
  expect(situacaoInteressado({ ...i, mudou: true, experimental_em: '2027-01-12', experimental_hora: '19:00', turma: 'Adulto' }, hoje)).toBe('A aula dia 12/01 às 19:00, Adulto saiu da agenda. Remarque.');
  expect(situacaoInteressado({ ...i, experimental_em: '2027-01-08' }, hoje)).toBe('Experimental foi dia 08/01. Veio?');
  expect(situacaoInteressado({ ...i, experimental_em: '2027-01-08', veio: true }, hoje)).toBe('Fez a experimental');
  expect(situacaoInteressado({ ...i, experimental_em: '2027-01-08', veio: false, falar: false, falar_em: '2027-01-12' }, hoje)).toBe('Falar em 12/01. Faltou na experimental');
});
test('a mensagem certa para cada momento', () => {
  expect(qualMensagem(i)).toBe('interessado');
  expect([null, true, false].map((veio) => qualMensagem({ experimental_em: hoje, veio }))).toEqual(['experimental_lembrete', 'experimental_depois', 'experimental_faltou']);
  expect(montarConvite(i, m, 'Academia $& Cia')).toBe('Oi, Rui, da Academia $& Cia. {outro}');
  expect(montarConvite({ ...i, experimental_em: '2027-01-12', experimental_hora: '19:00' }, m, 'A')).toBe('Aula dia 12/01 às 19:00');
  expect(montarConvite({ ...i, mudou: true, experimental_em: '2027-01-12' }, m, 'A')).toContain('A aula experimental dia 12/01 não vai mais acontecer');
  expect(quandoAula({ experimental_em: hoje, experimental_hora: '19:00', hoje: true })).toBe('hoje às 19:00');
});
test('origem em palavras', () => {
  expect(explicarOrigem({ origem: 'google', total: 1, vieram: 1, alunos: 1 })).toBe('1 pessoa. 1 fez a experimental, 1 virou aluno');
  expect(explicarOrigem({ origem: 'google', total: 5, vieram: 2, alunos: 0 })).toBe('5 pessoas. 2 fizeram a experimental, 0 viraram alunos');
});
