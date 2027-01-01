import { alcance, conferirComunicado, descreverPrevia, descreverPublico, mostrarQuando, type Rascunho } from '@/dados/avisos';
import { frequencia } from '@/dados/familia';
import { emDia, type ResumoCobranca } from '@/dados/financeiro';
import { descrever } from '@/dados/historico';

const base: Rascunho = { titulo: 'Seminário', texto: 'Sábado às 10h', publico: 'todos', alvos: [], agendar: false, data: '', hora: '' };
const c = (x: Partial<Rascunho> = {}) => conferirComunicado({ ...base, ...x }, '2027-01-10 18:00');

test('confere o comunicado antes de enviar', () => {
  expect(c()).toBeNull();
  expect(c({ titulo: ' a ' })).toMatch('título');
  expect(c({ texto: '  ' })).toMatch('Escreva');
  expect(c({ publico: undefined })).toMatch('quem');
  expect(c({ publico: 'turmas' })).toMatch('quem');
  expect(c({ publico: 'turmas', alvos: ['t'] })).toBeNull();
});
test('agendar só para um horário que ainda vem, em até um ano', () => {
  const a = (data: string, hora: string) => c({ agendar: true, data, hora });
  expect(a('10/01/2027', '18:01')).toBeNull();
  expect(a('10/01/2027', '18:00')).toMatch('não passou');
  expect(a('31/02/2027', '10:00')).toMatch('Data');
  expect(a('11/01/2027', '25:00')).toMatch('Hora');
  expect(a('09/01/2028', '10:00')).toBeNull();
  expect(a('10/01/2028', '10:00')).toMatch('um ano');
});
test('alcance e prévia em linguagem simples', () => {
  expect([alcance({ contas: 0, lidos: 0 }), alcance({ contas: 1, lidos: 0 }), alcance({ contas: 1, lidos: 1 }), alcance({ contas: 3, lidos: 1 }), alcance({ contas: 3, lidos: 3 })]).toEqual(['Não chegou a ninguém', 'Chegou a 1 pessoa. Ninguém leu ainda', 'Chegou a 1 pessoa. Já leu', 'Chegou a 3 pessoas. 1 leu', 'Chegou a 3 pessoas. Todas leram']);
  expect(descreverPrevia({ alunos: 4, contas: 2, sem_acesso: 1 }, 'todos')).toBe('Vai chegar a 2 pessoas. 1 aluno fica de fora, porque ele e o responsável não têm acesso ao app.');
  expect(descreverPrevia({ alunos: 0, contas: 0, sem_acesso: 0 }, 'turmas')).toBe('Nenhum aluno ativo neste público.');
  expect(descreverPrevia({ alunos: 2, contas: 0, sem_acesso: 2 }, 'turmas')).toBe('Ninguém deste público tem acesso ao app ainda.');
  expect(descreverPrevia({ alunos: 0, contas: 5, sem_acesso: 0 }, 'equipe')).toBe('Vai chegar a 5 pessoas.');
  expect(descreverPublico({ publico: 'turmas', alvos: [{ id: '1', nome: 'Kids' }, { id: '2', nome: 'Noite' }] })).toBe('Kids, Noite');
});
test('horário sempre no fuso da academia', () => expect(mostrarQuando('2027-01-11T01:30:00Z')).toBe('10/01/2027 às 22:30'));

test('situação dos pagamentos no Início', () => {
  const cob = (x: Partial<ResumoCobranca>): ResumoCobranca => ({ id: 'c', numero: 1, pagador: 'Marta', vencimento: '2027-02-10', valor: 15000, multa: 0, juros: 0, situacao: 'aberta', alunos: ['Caio'], descricao: 'Mensal', comprovante: false, pago_em: null, ...x });
  expect(emDia([], '2027-01-10')).toBeNull();
  expect(emDia([cob({ situacao: 'atrasada', vencimento: '2027-01-05' })], '2027-01-10')).toBeNull();
  expect(emDia([cob({ vencimento: '2027-03-10' }), cob({})], '2027-01-10')).toEqual({ titulo: 'Pagamentos em dia', detalhe: 'O próximo vence em 10/02/2027' });
  expect(emDia([cob({ situacao: 'paga' })], '2027-01-10')?.detalhe).toBe('Nada em aberto');
  expect(emDia([cob({ comprovante: true, vencimento: '2027-01-10' })], '2027-01-10')?.titulo).toBe('Comprovante em conferência');
  expect([0, 1, 8].map((mes) => frequencia({ mes }))).toEqual(['Nenhum treino', '1 treino', '8 treinos']);
});
test('histórico descreve os comunicados', () => {
  const r = (acao: 'insert' | 'update' | 'delete', depois: object) => descrever({ id: 1, quem: 'Ana', tabela: 'comunicados', acao, alvo: 'Seminário', antes: null, depois: depois as Record<string, unknown>, criado_em: '' }, {});
  expect(r('insert', {})).toBe('Enviou o comunicado "Seminário"');
  expect(r('update', { quando: '2027-01-11T01:30:00Z' })).toMatch(/^Agendou o comunicado "Seminário" para 10\/01\/2027,? 22:30$/);
  expect(r('delete', { agendado: true })).toBe('Cancelou o comunicado agendado "Seminário"');
  expect(r('delete', { agendado: false })).toBe('Retirou o comunicado "Seminário"');
});
