import { descrever } from '@/dados/historico';
import { explicarRisco, linkWhatsApp, preencher, retornoEm, situacaoContato, type Contato } from '@/dados/retencao';

const r = { motivo: 'sem_treino' as const, dias: 12, ultimo: '2027-01-01', recentes: 2, antes: 9 };
test('explica o motivo em palavras', () => {
  expect(explicarRisco(r)).toBe('Sem treinar há 12 dias');
  expect(explicarRisco({ ...r, ultimo: null })).toBe('Ainda não treinou há 12 dias');
  expect(explicarRisco({ ...r, motivo: 'queda' })).toBe('Caiu de 9 para 2 treinos');
  expect(explicarRisco({ ...r, motivo: 'queda', recentes: 1 })).toBe('Caiu de 9 para 1 treino');
});
test('situação do contato', () => {
  const c: Contato = { id: 'c', canal: 'whatsapp', resultado: 'vai_voltar', observacao: null, retorno_em: '2027-01-20', em: '', por: 'Rita', meu: true };
  expect([situacaoContato(null), situacaoContato(c), situacaoContato({ ...c, retorno_em: null })]).toEqual(['Ninguém falou ainda', 'Falar em 20/01. Vai voltar', 'Vai voltar']);
});
test('preenche a mensagem e monta o link', () => {
  const v = { nome: 'Marta', aluno: 'Caio', academia: 'Academia $& Cia' };
  expect(preencher('Oi, {nome}! {aluno} e {aluno}, da {academia}. {outro}', v)).toBe('Oi, Marta! Caio e Caio, da Academia $& Cia. {outro}');
  expect(linkWhatsApp('81999990000', 'Oi & tchau?')).toBe('https://wa.me/5581999990000?text=Oi%20%26%20tchau%3F');
});
test('retorno em dias corridos', () => expect([retornoEm('2027-01-30', 3), retornoEm('2027-01-30', null)]).toEqual(['2027-02-02', null]));
test('histórico', () => expect(descrever({ id: 1, quem: 'Ana', tabela: 'regras_retencao', acao: 'update', alvo: null, antes: null, depois: { dias: 15 }, criado_em: '' }, {})).toBe('Mudou o aviso de alunos em risco: 15 dias sem treinar e mensagens prontas'));
