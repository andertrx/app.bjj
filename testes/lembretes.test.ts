import { descrever } from '@/dados/historico';
import { comAtual, conferirLembretes, mostrarPrazo, resumirEnvios, type Regra, type TipoLembrete } from '@/dados/lembretes';

const regra = (x: Partial<Regra> = {}): Regra => ({ ligado: false, quando: 3, texto: '', ...x });
const c = (x: Partial<Record<TipoLembrete, Regra>>) => conferirLembretes({ regras: { vence: regra(), venceu: regra({ quando: 1 }), atrasada: regra({ quando: 7 }), aula: regra(), ...x } });

test('confere os lembretes antes de salvar', () => {
  expect(c({})).toBeNull();
  expect(c({ vence: regra({ texto: ' oi ' }) })).toMatch('Antes de vencer: escreva');
  expect(c({ venceu: regra({ ligado: true, quando: 5 }), atrasada: regra({ ligado: true, quando: 5 }) })).toMatch('depois do primeiro');
  expect(c({ venceu: regra({ quando: 5 }), atrasada: regra({ ligado: true, quando: 5 }) })).toBeNull();
});
test('prazos em palavras', () => expect([mostrarPrazo('vence', 1), mostrarPrazo('atrasada', 7), mostrarPrazo('aula', 1), mostrarPrazo('aula', 3)]).toEqual(['1 dia antes', '7 dias depois', '1 hora antes', '3 horas antes']));
test('o valor guardado sempre aparece entre as opções', () => expect([comAtual([1, 3], 2), comAtual([1, 3], 3)]).toEqual([[1, 2, 3], [1, 3]]));
test('resumo dos envios', () => {
  expect(resumirEnvios({ email: 1, push: 0, fila: 0, falhas: 0 })).toBe('1 e-mail e 0 notificações em 30 dias');
  expect(resumirEnvios({ email: 2, push: 1, fila: 3, falhas: 1 })).toBe('2 e-mails e 1 notificação em 30 dias. 3 na fila. 1 sem sucesso');
});
test('histórico', () => {
  const h = (ligados: string[]) => descrever({ id: 1, quem: 'Ana', tabela: 'regras_lembrete', acao: 'update', alvo: null, antes: null, depois: { ligados, das: 8, ate: 20 }, criado_em: '' }, {});
  expect(h(['vence', 'aula'])).toBe('Mudou os lembretes. Ligados: antes de vencer, aula reservada. Envios das 8h às 20h');
  expect(h([])).toMatch('Todos desligados');
});
