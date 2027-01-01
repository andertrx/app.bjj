import { descrever } from '@/dados/historico';
import { mostrarPreco, novaChave, pecas, porNoCarrinho, resumirEstoque, resumirItens, selarPedido, separarLista, totalDoCarrinho, type NoCarrinho } from '@/dados/loja';

jest.mock('@/dados/supabase', () => ({ chamar: jest.fn(), supabase: {} }));
const item = (x: Partial<NoCarrinho> = {}): NoCarrinho => ({ variacao: 'a', nome: 'Kimono', tamanho: 'A1', cor: 'Branco', preco: 30000, livre: 3, quantidade: 1, ...x });
const comum = (s: string) => s.replace(/\u00a0/g, ' ');
const v = (livre: number, ativa = true) => ({ id: `${livre}`, tamanho: '', cor: '', codigo: null, preco: null, ativa, livre, separadas: 0 });

test('lista digitada vira opções, sem vazios nem repetidos', () => expect(separarLista(' A1, a1;A2\n ,A3 ')).toEqual(['A1', 'A2', 'A3']));
test('preço único ou a partir de', () => expect([mostrarPreco([30000, 30000]), mostrarPreco([30000, 25000]), mostrarPreco([])].map(comum)).toEqual(['R$ 300,00', 'A partir de R$ 250,00', '']));
test('carrinho soma a mesma peça e respeita o estoque', () => {
  const c = porNoCarrinho(porNoCarrinho([item()], item({ quantidade: 5 })), item({ variacao: 'b', preco: 1000, quantidade: 2 }));
  expect([c.length, c[0].quantidade, pecas(c), totalDoCarrinho(c)]).toEqual([2, 3, 5, 92000]);
});
test('resumo do estoque ignora o que está fora da loja', () => {
  const r = (...vs: ReturnType<typeof v>[]) => resumirEstoque({ variacoes: vs, avisar_em: 2 }).texto;
  expect([r(), r(v(0), v(9, false)), r(v(2), v(5)), r(v(5), v(6))]).toEqual(['Sem tamanhos', 'Esgotado', 'Acabando: 1 de 2', '11 peças']);
});
test('situação do pedido', () => {
  const s = (situacao: never, pagamento: never) => selarPedido({ situacao, pagamento }).titulo;
  expect([s('novo' as never, 'aberta' as never), s('novo' as never, 'paga' as never), s('pronto' as never, 'paga' as never), s('entregue' as never, 'atrasada' as never), s('cancelado' as never, 'estornada' as never)]).toEqual(['Falta pagar', 'Pago', 'Pronto para retirar', 'Pagamento atrasado', 'Cancelado']);
});
test('itens em uma linha', () => expect(resumirItens([{ id: '1', nome: 'Kimono', tamanho: 'A1', cor: '', preco: 1, quantidade: 2 }, { id: '2', nome: 'Faixa', tamanho: '', cor: '', preco: 1, quantidade: 1 }])).toBe('2 x Kimono (A1), Faixa'));
test('chave do pedido é um identificador válido', () => expect(novaChave()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/));
test('histórico', () => {
  const h = (tabela: string, acao: 'insert' | 'update' | 'delete', alvo: string, depois: object) => comum(descrever({ id: 1, quem: 'Ana', tabela, acao, alvo, antes: null, depois: depois as never, criado_em: '' }, {}));
  expect(h('pedidos', 'insert', '7', { app: true, valor: 30000 })).toBe('Fez o pedido 7 da loja, R$ 300,00');
  expect(h('pedidos', 'update', '7', { troca: 'Kimono', de: 'A1', para: 'A2' })).toBe('Trocou no pedido 7 da loja: Kimono, de A1 para A2');
  expect(h('estoque_movimentos', 'update', 'Kimono, A1', { tipo: 'contagem', quantidade: -1 })).toBe('Acertou a contagem de Kimono, A1: menos 1 peça');
  expect(h('produtos', 'update', 'Kimono', { preco: 31000, preco_antes: 30000 })).toBe('Alterou Kimono. Preço: de R$ 300,00 para R$ 310,00');
  expect(h('lojas', 'update', '', { aberta: true, prazo: 2 })).toMatch('Prazo para pagar: 2 dias');
});
