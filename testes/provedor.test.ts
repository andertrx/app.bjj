import { descrever, type Registro } from '@/dados/historico';
import { nomeCartao, nomePendencia, oQueFazer } from '@/dados/provedor';

const r = (x: Partial<Registro>): Registro => ({ id: 1, quem: 'Dora', tabela: 'contas_provedor', acao: 'insert', alvo: 'Academia LTDA', antes: null, depois: {}, criado_em: '', ...x });

test('o histórico conta o que aconteceu com o Asaas', () => {
  const frases = [
    descrever(r({ depois: { ambiente: 'teste' } }), {}),
    descrever(r({ acao: 'delete', depois: { ambiente: 'producao' } }), {}),
    descrever(r({ tabela: 'cartoes_salvos', alvo: 'Davi' }), {}),
    descrever(r({ tabela: 'cartoes_salvos', acao: 'delete', alvo: 'Davi' }), {}),
    descrever(r({ tabela: 'pendencias_provedor', acao: 'update', alvo: 'pago_em_dobro', depois: { numero: 7 } }), {}),
    descrever(r({ tabela: 'pagamentos', alvo: 'Davi', depois: { numero: 7, valor: 15000, forma: 'pix', dispensado: 0, asaas: true } }), {}).replace(/\u00a0/g, ' '),
  ];
  expect(frases).toEqual([
    'Conectou a conta do Asaas de Academia LTDA, no ambiente de teste',
    'Desligou a conta do Asaas de Academia LTDA',
    'Davi autorizou o cartão automático',
    'Davi retirou a autorização do cartão automático',
    'Resolveu um aviso do Asaas: pagamento em dobro, cobrança 7',
    'O Asaas confirmou o pagamento de Davi: R$ 150,00 em Pix, cobrança 7',
  ]);
});
test('todo aviso diz o que fazer', () => expect(Object.keys(oQueFazer)).toEqual(Object.keys(nomePendencia)));
test('cartão aparece só com bandeira e final', () => {
  expect(nomeCartao('VISA', '2220')).toBe('Visa final 2220');
  expect(nomeCartao('UNKNOWN', null)).toBe('Cartão final ????');
});
