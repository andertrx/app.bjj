import { desde, filtrar, parada, type Cliente } from '@/dados/central';

const agora = new Date(2027, 5, 30, 12);
const antes = (dias: number) => new Date(agora.getTime() - dias * 86_400_000).toISOString();
const c = (p: Partial<Cliente>): Cliente => ({ id: 'x', nome: 'Academia', cidade: 'Recife', telefone: null, cnpj: null, situacao: 'ativa', demonstracao: false, criado_em: antes(90), donos: [], unidades: 1, equipe: 1, alunos: 0, pessoas: 1, esporte: 'jiu_jitsu', ativas: 1, ultimo_acesso: null, ...p });

test('acha o cliente pelo nome, pela cidade e pelo dono, sem ligar para acento', () => {
  const lista = [c({ id: 'a', nome: 'Tatame Leão' }), c({ id: 'b', cidade: 'São Luís' }), c({ id: 'c', donos: [{ nome: 'José Brandão', email: 'ze@teste.local' }] })];
  const achar = (b: string) => filtrar(lista, b, null).map((x) => x.id).join();
  expect(achar('leao')).toBe('a');
  expect(achar('sao lu')).toBe('b');
  expect(achar('jose')).toBe('c');
  expect(achar('ZE@teste')).toBe('c');
  expect(achar('')).toBe('a,b,c');
});

test('sem uso: só ativa, com mais de 30 dias e sem ninguém entrando', () => {
  const t = agora.getTime();
  expect(parada(c({ ativas: 0 }), t)).toBe(true);
  expect(parada(c({ ativas: 2 }), t)).toBe(false);
  expect(parada(c({ ativas: 0, criado_em: antes(3) }), t)).toBe(false);
  expect(parada(c({ ativas: 0, situacao: 'suspensa' }), t)).toBe(false);
  expect(filtrar([c({ id: 'a', ativas: 0 }), c({ id: 'b', situacao: 'suspensa' })], '', 'parada', t).map((x) => x.id)).toEqual(['a']);
  expect(filtrar([c({ id: 'a' }), c({ id: 'b', situacao: 'suspensa' })], '', 'suspensa', t).map((x) => x.id)).toEqual(['b']);
});

test('último acesso em palavras', () => {
  expect(desde(null, agora)).toBe('ainda ninguém entrou');
  expect(desde(new Date(2027, 5, 30, 0, 5).toISOString(), agora)).toBe('hoje');
  expect(desde(new Date(2027, 5, 29, 23, 50).toISOString(), agora)).toBe('ontem');
  expect(desde(antes(5), agora)).toBe('há 5 dias');
  expect(desde(antes(60), agora)).toMatch(/^em \d\d\/\d\d\/2027$/);
});
