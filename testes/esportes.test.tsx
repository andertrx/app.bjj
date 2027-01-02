import { render, screen } from '@testing-library/react-native';

import { comPeca } from '@/dados/esportes';
import { nomeDoPasso } from '@/dados/graduacao';
import { descrever } from '@/dados/historico';
import { TemaProvider } from '@/tema/Tema';
import { descreverFaixa, Faixa, type DesenhoFaixa } from '@/ui/Faixa';

const corda: DesenhoFaixa = { nome: 'azul e branca, 7º khan', cor: '#1f4fa3', corAlternada: '#f3f1ea', corPonteira: '#1f4fa3', corGrau: '#f3f1ea', grausMaximo: 0, esporte: 'muay_thai' };

test('no muay thai, faixa vira corda', () => {
  expect(comPeca('muay_thai', 'Faixas e exigências da faixa')).toBe('Cordas e exigências da corda');
  expect(comPeca('judo', 'Faixa atual')).toBe('Faixa atual');
  expect(comPeca(undefined, 'Faixa atual')).toBe('Faixa atual');
  expect(descreverFaixa(corda, 0)).toBe('Corda azul e branca, 7º khan');
  expect(descreverFaixa({ nome: 'preta, 1º dan', grausMaximo: 0, esporte: 'judo' }, 0)).toBe('Faixa preta, 1º dan');
  expect(nomeDoPasso({ tipo: 'faixa', faixa: { ...corda, id: '1' }, grau: 0 } as never)).toBe('corda azul e branca, 7º khan');
});
test('o histórico fala a língua da academia', () => {
  const r = { id: 1, quem: 'Ana', tabela: 'graduacoes', acao: 'insert', alvo: 'Leo', antes: null, depois: { faixa: 'preta', grau: 0, graus: 0, tipo: 'inicial', data: '2027-01-02' }, criado_em: '' } as never;
  expect(descrever(r, {}, 'muay_thai')).toBe('Informou a corda atual de Leo: corda preta');
  expect(descrever(r, {})).toBe('Informou a faixa atual de Leo: faixa preta');
});
test('desenha a corda com o nome para o leitor de tela', async () => {
  await render(
    <TemaProvider>
      <Faixa desenho={corda} graus={0} />
    </TemaProvider>,
  );
  expect(await screen.findByLabelText('Corda azul e branca, 7º khan')).toBeTruthy();
});
