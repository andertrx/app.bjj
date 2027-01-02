import { explicarDivida, linhaContato, montarMensagem, situacaoAtestado, situacaoCobranca, type ContatoCobranca, type FichaDevedor } from '@/dados/atrasados';

const c: ContatoCobranca = { id: 'c', canal: 'whatsapp', resultado: 'prometeu', ate: '2027-01-20', observacao: null, em: '', por: 'Rita', meu: true };
const f: FichaDevedor = { nome: 'Marta Mãe', demonstracao: false, ve_telefone: true, telefone: '81999990000', total: 20400, venceu: '2027-01-05', combinado: null, mensagem: 'Oi, {nome}! {academia}: {valor}, de {vencimento}. {outro}', pix: null, cobrancas: [], contatos: [] };

test('dívida e situação em palavras', () => {
  expect(explicarDivida({ quantas: 1, dias: 1, alunos: [] })).toBe('1 cobrança, há 1 dia');
  expect(explicarDivida({ quantas: 2, dias: 20, alunos: ['Bia', 'Caio'] })).toBe('2 cobranças, há 20 dias. Bia, Caio');
  expect(situacaoCobranca({ contato: null, quebrou: false })).toBe('Ninguém falou ainda');
  expect(situacaoCobranca({ contato: c, quebrou: false })).toBe('Prometeu pagar em 20/01');
  expect(situacaoCobranca({ contato: c, quebrou: true })).toBe('Prometeu para 20/01 e não pagou');
  expect(situacaoCobranca({ contato: { ...c, resultado: 'sem_resposta' }, quebrou: false })).toBe('Falar em 20/01. Não respondeu');
  expect(linhaContato(c)).toBe('WhatsApp: prometeu pagar em 20/01/2027');
});
test('mensagem preenchida, com o Pix quando existe', () => {
  expect(montarMensagem(f, 'Academia $& Cia')).toBe('Oi, Marta! Academia $& Cia: R$\u00a0204,00, de 05/01/2027. {outro}');
  expect(montarMensagem({ ...f, mensagem: 'Combinado: {combinado}', combinado: '2027-01-10', pix: { chave: 'pix@x', nome: 'Ana' } }, 'A')).toBe('Combinado: 10/01/2027\n\nChave Pix: pix@x (Ana)');
});
test('atestado', () => {
  expect([-3, 0, 1, 15].map((dias) => situacaoAtestado({ dias, validade: '2027-01-20' }))).toEqual(['Venceu em 20/01/2027', 'Vence hoje', 'Vence em 20/01/2027, daqui a 1 dia', 'Vence em 20/01/2027, daqui a 15 dias']);
});
