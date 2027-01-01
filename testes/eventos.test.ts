import { conferirEvento, idadesDoEvento, mostrarResultados, paraSalvar, quadroDeMedalhas, quandoEvento, separarEventos, situacaoInscricao, vagasDoEvento, type Evento, type Inscricao, type Rascunho } from '@/dados/eventos';
import { descrever } from '@/dados/historico';

jest.mock('@/dados/supabase', () => ({ chamar: jest.fn() }));
const r = (x: Partial<Rascunho> = {}): Rascunho => ({ tipo: 'seminario', titulo: 'Seminário', descricao: '', local: 'Tatame', link: '', dia: '13/03/2027', hora: '09:00', diaFim: '', horaFim: '', ate: '', vagas: '', preco: 0, idadeMin: '', idadeMax: '', publicado: true, ...x });
const i = (x: Partial<Inscricao> = {}): Inscricao => ({ id: '1', aluno_id: 'a', nome: 'Ana', cobranca: null, pagamento: null, vencimento: null, presente: null, resultados: [], ...x });
const AGORA = '2027-03-10 08:00';

test('formulário certo passa', () => expect(conferirEvento(r({ horaFim: '12:00', ate: '13/03/2027', vagas: '20', preco: 9000, idadeMin: '16', idadeMax: '40', link: 'site.com.br/x' }), AGORA)).toBeNull());
test.each([
  [{ titulo: ' ' }, 'Dê um nome ao evento.'], [{ dia: '31/02/2027' }, 'Confira o dia.'], [{ hora: '25:00' }, 'Confira a hora.'],
  [{ dia: '10/03/2027', hora: '07:59' }, 'Escolha um dia e uma hora que ainda não passaram.'],
  [{ diaFim: '14/03/2027' }, 'Informe a hora em que termina.'], [{ horaFim: '08:00' }, 'O fim precisa ser depois do começo.'],
  [{ local: '' }, 'Informe o local.'], [{ link: 'javascript:alert(1)' }, 'Confira o link do organizador.'], [{ ate: '14/03/2027' }, 'O prazo de inscrição vai até o dia do evento.'],
  [{ vagas: '0' }, 'Confira as vagas.'], [{ preco: 50 }, 'O preço começa em R$ 1,00.'], [{ idadeMin: '20', idadeMax: '10' }, 'Confira as idades.'],
] as [Partial<Rascunho>, string][])('recusa %j', (x, falta) => expect(conferirEvento(r(x), AGORA)).toBe(falta));
test('evento que já passou continua editável no mesmo dia e hora; rascunho pode ter qualquer data', () => {
  expect(conferirEvento(r({ dia: '01/03/2027' }), AGORA, '2027-03-01 09:00')).toBeNull();
  expect(conferirEvento(r({ dia: '01/03/2027', publicado: false }), AGORA)).toBeNull();
});
test('o que vai para o servidor', () => {
  expect(paraSalvar(r({ diaFim: '14/03/2027', horaFim: '08:00', link: 'http://copa.com/2027', vagas: '30' }), true)).toMatchObject({ comeca: '2027-03-13 09:00', termina: '2027-03-14 08:00', link: 'https://copa.com/2027', vagas: '30', idade_min: null, inscricoes_ate: null, avisar: true });
  expect(paraSalvar(r(), false)).toMatchObject({ termina: null, link: null, vagas: null });
});
test('frases', () => {
  expect(quandoEvento({ comeca: '2027-03-13 09:00', termina: null })).toMatch(/^S[áa]b.*, 13\/03\/2027, às 09:00$/);
  expect(quandoEvento({ comeca: '2027-03-13 09:00', termina: '2027-03-13 12:00' })).toMatch(/das 09:00 às 12:00$/);
  expect(quandoEvento({ comeca: '2027-03-13 09:00', termina: '2027-03-14 18:00' })).toMatch(/até 14\/03\/2027, às 18:00$/);
  expect([idadesDoEvento({ idade_min: 4, idade_max: 15 }), idadesDoEvento({ idade_min: 18, idade_max: null }), idadesDoEvento({ idade_min: null, idade_max: 15 }), idadesDoEvento({ idade_min: null, idade_max: null })]).toEqual(['De 4 a 15 anos', 'A partir de 18 anos', 'Até 15 anos', 'Todas as idades']);
  expect([vagasDoEvento({ vagas: null, inscritos: 9 }), vagasDoEvento({ vagas: 5, inscritos: 4 }), vagasDoEvento({ vagas: 5, inscritos: 2 }), vagasDoEvento({ vagas: 5, inscritos: 5 })]).toEqual(['Sem limite de vagas', 'Resta 1 vaga', 'Restam 3 vagas', 'Vagas esgotadas']);
  expect([situacaoInscricao(i()), situacaoInscricao(i({ pagamento: 'aberta', vencimento: '2027-03-12' })), situacaoInscricao(i({ pagamento: 'paga' })), situacaoInscricao(i({ pagamento: 'aberta', vencimento: '2027-03-12', comprovante: true }))]).toEqual(['Inscrição confirmada', 'A pagar até 12/03/2027', 'Pago', 'Comprovante em análise']);
});
test('medalhas', () => {
  const um = i({ resultados: [{ id: '1', categoria: 'Azul', colocacao: 'ouro' }, { id: '2', categoria: 'Absoluto', colocacao: 'participou' }] });
  expect(mostrarResultados(um.resultados)).toBe('Ouro em Azul. Participou em Absoluto');
  expect(quadroDeMedalhas([um, um, i({ resultados: [{ id: '3', categoria: 'Roxa', colocacao: 'bronze' }] })])).toBe('2 ouros, 1 bronze');
  expect(quadroDeMedalhas([i()])).toBe('');
});
test('separa próximos, anteriores e rascunhos', () => {
  const e = (id: string, publicado: boolean, acabou: boolean) => ({ id, publicado, acabou }) as Evento;
  const s = separarEventos([e('a', true, true), e('b', true, true), e('c', true, false), e('d', false, false)]);
  expect([s.anteriores, s.proximos, s.rascunhos].map((l) => l.map((x) => x.id).join())).toEqual(['b,a', 'c', 'd']);
});
test('histórico', () => {
  const h = (tabela: string, acao: 'insert' | 'update' | 'delete', alvo: string, depois: object) => descrever({ id: 1, quem: 'Ana', tabela, acao, alvo, antes: null, depois: depois as never, criado_em: '' }, {}).replace(/\u00a0/g, ' ');
  expect(h('eventos', 'insert', 'Copa', { publicado: true, quando: '13/03 às 09:00', valor: 9000 })).toBe('Criou o evento Copa, dia 13/03 às 09:00, R$ 90,00');
  expect(h('eventos', 'update', 'Copa', { cancelado: true, motivo: 'Choveu' })).toBe('Cancelou o evento Copa. Motivo: Choveu');
  expect(h('evento_inscricoes', 'insert', 'Caio', { evento: 'Copa', valor: 0, app: true })).toBe('Inscreveu Caio em Copa, pelo app');
  expect(h('competicao_resultados', 'delete', 'Caio', { evento: 'Copa', categoria: 'Azul' })).toBe('Apagou o resultado de Caio em Copa: Azul');
});
