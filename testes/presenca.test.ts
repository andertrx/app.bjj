import AsyncStorage from '@react-native-async-storage/async-storage';

import { comCopia, esquecerCopias } from '@/dados/aparelho';
import { aplicar, aulaDaVez, restante, type AlunoChamada, type Chamada, type Pendente } from '@/dados/chamada';
import { descrever } from '@/dados/historico';
import { checkinsDaVez, codigoAgora, lerCodigo, type Checkin } from '@/dados/presenca';
import type { Aula } from '@/dados/turmas';
import { nomeDoMes, semanasDoMes, somarMeses } from '@/dados/validar';

const aluno = (id: string, x: Partial<AlunoChamada> = {}): AlunoChamada => ({ id, nome: id, foto: null, nascimento: null, eu: false, lugar: 'fixo', situacao: null, origem: null, atrasado: false, checkin: null, treinos30: 0, ultimo: null, alerta: null, ...x });
const chamada = (alunos: AlunoChamada[]) => ({ id: 'aula', chamada_encerrada: false, alunos }) as Chamada;
const pendente = (marcas: Pendente['marcas'], encerrar: string | null = null): Pendente => ({ aula: 'aula', academia: 'a', titulo: 'Kids', marcas, encerrar, erro: null });
const situacoes = (c: Chamada) => Object.fromEntries(c.alunos.map((a) => [a.id, a.situacao]));

describe('chamada no aparelho', () => {
  const c = chamada([aluno('ana', { situacao: 'pendente', checkin: 'x' }), aluno('bia'), aluno('eu', { situacao: 'pendente', checkin: 'x', eu: true })]);
  test('mostra as marcas antes do envio e inclui quem não estava na lista', () => {
    const r = aplicar(c, pendente({ ana: { situacao: 'confirmada', em: '1', nome: 'ana' }, caio: { situacao: 'confirmada', em: '1', nome: 'caio' } }));
    expect(situacoes(r)).toEqual({ ana: 'confirmada', bia: null, eu: 'pendente', caio: 'confirmada' });
  });
  test('desfazer volta ao check-in, ou a nada', () => {
    const r = aplicar(chamada([aluno('ana', { situacao: 'confirmada', checkin: 'x' }), aluno('bia', { situacao: 'confirmada' })]), pendente({ ana: { situacao: 'limpar', em: '1', nome: '' }, bia: { situacao: 'limpar', em: '1', nome: '' } }));
    expect(situacoes(r)).toEqual({ ana: 'pendente', bia: null });
  });
  test('encerrar deixa sem presença quem não foi confirmado, menos quem encerra', () => {
    const r = aplicar(c, pendente({}, '1'));
    expect(r.chamada_encerrada).toBe(true);
    expect(situacoes(r)).toEqual({ ana: 'recusada', bia: null, eu: 'pendente' });
  });
  test('depois do envio, só sobra o que foi marcado no meio do caminho', () => {
    const enviado = pendente({ ana: { situacao: 'confirmada', em: '1', nome: '' }, bia: { situacao: 'confirmada', em: '1', nome: '' } });
    expect(restante(enviado, enviado)).toBeNull();
    const atual = pendente({ ...enviado.marcas, ana: { situacao: 'limpar', em: '2', nome: '' } }, '3');
    expect(restante(atual, enviado)).toEqual(pendente({ ana: { situacao: 'limpar', em: '2', nome: '' } }, '3'));
  });
});

describe('cópia no aparelho', () => {
  const caiu = () => Promise.reject(new TypeError('Failed to fetch'));
  test('sem internet devolve a última resposta, sem o dado sensível', async () => {
    await comCopia('x', async () => ({ nome: 'Ana', alerta: 'asma' }), (d) => ({ ...d, alerta: '' }));
    expect(await comCopia('x', caiu)).toEqual({ nome: 'Ana', alerta: '' });
  });
  test('recusa do servidor não mostra cópia velha', async () => {
    await comCopia('x', async () => 1);
    await expect(comCopia('x', () => Promise.reject({ code: '42501' }))).rejects.toEqual({ code: '42501' });
  });
  test('sair da conta apaga as cópias e guarda a chamada por enviar', async () => {
    await comCopia('x', async () => 1);
    await AsyncStorage.setItem('chamadas:u', '{}');
    await esquecerCopias();
    await expect(comCopia('x', caiu)).rejects.toThrow();
    expect(await AsyncStorage.getItem('chamadas:u')).toBe('{}');
  });
});

test('aula da vez: a que está acontecendo ou a próxima, e por fim a que ficou aberta', () => {
  const a = (id: string, x: Partial<Aula>) => ({ id, situacao: 'agendada', terminou: false, minha: true, pode_chamar: true, chamada_encerrada: false, ...x }) as Aula;
  const velha = a('velha', { terminou: true });
  expect(aulaDaVez([velha, a('outra', { minha: false }), a('cancelada', { situacao: 'cancelada' }), a('agora', {})], true)?.id).toBe('agora');
  expect(aulaDaVez([velha, a('feita', { chamada_encerrada: true })], true)?.id).toBe('velha');
  expect(aulaDaVez([a('velha', { terminou: true, pode_chamar: false })], true)).toBeUndefined();
});

test('check-ins da vez: some o bloqueado quando há o que fazer', () => {
  const k = (aluno: string, aula: string, estado: Checkin['estado']) => ({ aluno, aula, estado }) as Checkin;
  expect(checkinsDaVez([k('ana', '1', 'pode'), k('ana', '2', 'bloqueado'), k('bia', '1', 'bloqueado'), k('bia', '2', 'bloqueado')]).map((c) => c.aluno + c.aula)).toEqual(['ana1', 'bia1']);
});

test('código do QR acompanha o relógio do servidor e vence', () => {
  const t0 = Date.parse('2027-01-01T12:00:00Z');
  const c = { agora: new Date(t0 + 5000).toISOString(), abre: '', situacao: 'aberto' as const, recebido: 1000, codigos: [0, 30_000].map((d, i) => ({ de: new Date(t0 + d).toISOString(), codigo: `c${i}` })) };
  expect(codigoAgora(c, 1000)).toBe('c0');
  expect(codigoAgora(c, 1000 + 26_000)).toBe('c1');
  expect(codigoAgora(c, 1000 + 56_000)).toBeNull();
  const codigo = `${'a'.repeat(8)}-aaaa-4aaa-8aaa-${'a'.repeat(12)}_60000000_${'b'.repeat(24)}`;
  expect(lerCodigo(`https://site/checkin/${codigo}`)).toBe(codigo);
  expect(lerCodigo('https://outro.site/promo')).toBeNull();
});

test('calendário começa na segunda e cobre o mês inteiro', () => {
  const fev = semanasDoMes('2027-02-10');
  expect(fev).toHaveLength(4);
  expect(fev[0][0]).toBe('2027-02-01');
  const ago = semanasDoMes('2027-08-01');
  expect(ago).toHaveLength(6);
  expect(ago[0]).toEqual([null, null, null, null, null, null, '2027-08-01']);
  expect(ago.flat().filter(Boolean)).toHaveLength(31);
  expect(somarMeses('2027-01-31', -1)).toBe('2026-12-01');
  expect(nomeDoMes('2027-03-01')).toBe('Março de 2027');
});

test('histórico da chamada em frase', () => {
  const r = (depois: object) => descrever({ id: 1, quem: '', tabela: 'chamadas', acao: 'update', alvo: 'Kids', antes: null, depois: { data: '2027-01-05', hora: '19:00', ...depois }, criado_em: '' }, {});
  expect(r({ encerrada: true, presentes: 8 })).toBe('Encerrou a chamada de Kids em 05/01/2027, 19:00. Presentes: 8');
  expect(r({ encerrada: false })).toBe('Reabriu a chamada de Kids em 05/01/2027, 19:00');
  expect(r({ mudancas: 2, depois: true })).toContain('Corrigiu a chamada');
});
