import { detalheFederacao, filtrarFederacoes, resumoRegistro, tituloFederacao, type Federacao, type RegistroFederacao } from '@/dados/federacoes';
import { descrever } from '@/dados/historico';

const lista: Federacao[] = [
  { id: 'a', sigla: 'IBJJF', nome: 'International Brazilian Jiu-Jitsu Federation', uf: null },
  { id: 'b', sigla: 'FPJJ', nome: 'Federação Paulista de Jiu-Jitsu', uf: 'SP' },
  { id: 'c', sigla: null, nome: 'Federação Gaúcha de Judô', uf: 'RS' },
];
const ids = (busca: string) => filtrarFederacoes(lista, busca).map((f) => f.id).join('');
const r: RegistroFederacao = { id: 'r', federacao: 'a', outra: null, sigla: 'IBJJF', nome: 'International', uf: null, numero: '123', validade: null, prazo: null, conferido_em: null };

test('busca por sigla, nome, estado e sem acento', () => {
  expect(ids('')).toBe('abc');
  expect(ids('ibjjf')).toBe('a');
  expect(ids('sao paulo')).toBe('b');
  expect(ids('gaucha judo')).toBe('c');
  expect(ids('jiu jitsu')).toBe('ab');
  expect(ids('RS')).toBe('c');
  expect(ids('xyz')).toBe('');
});
test('com sigla mostra o nome embaixo; sem sigla, o estado', () => {
  expect([tituloFederacao(lista[1]), detalheFederacao(lista[1])]).toEqual(['FPJJ', 'Federação Paulista de Jiu-Jitsu']);
  expect([tituloFederacao(lista[2]), detalheFederacao(lista[2])]).toEqual(['Federação Gaúcha de Judô', 'Rio Grande do Sul']);
});
test('resumo do registro', () => {
  expect(resumoRegistro(r)).toBe('Registro 123');
  expect(resumoRegistro({ ...r, numero: null })).toBe('Sem número ainda');
  expect(resumoRegistro({ ...r, validade: '2027-03-01', prazo: 'vencendo' })).toBe('Registro 123, vale até 01/03/2027');
  expect(resumoRegistro({ ...r, validade: '2026-03-01', prazo: 'vencido' })).toBe('Registro 123, venceu em 01/03/2026');
});
test('histórico', () => {
  const h = (acao: string, depois: unknown = null) => descrever({ id: 1, quem: 'Ana', tabela: 'registros_federacao', acao, alvo: 'Leo', antes: null, depois, criado_em: '' } as never, {});
  expect(h('insert')).toBe('Incluiu uma federação de Leo');
  expect(h('update', { campos: ['conferido_em', 'conferido_por'] })).toBe('Mudou a conferência da federação de Leo');
  expect(h('update', { campos: ['conferido_em', 'numero'] })).toBe('Alterou uma federação de Leo');
  expect(h('delete')).toBe('Retirou uma federação de Leo');
});
