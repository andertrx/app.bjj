import { act, render, screen } from '@testing-library/react-native';
import type { UseQueryResult } from '@tanstack/react-query';

import { TemaProvider } from '@/tema/Tema';
import { Consulta } from '@/ui/Consulta';
import { Contado } from '@/ui/Contado';
import { parteDoValor } from '@/ui/estreia';
import { Texto } from '@/ui/Texto';

test('no meio da contagem, o formato é o mesmo do valor final', () => {
  expect(parteDoValor('R$ 1.234,56', 0.5)).toBe('R$ 617,28');
  expect(parteDoValor('-R$ 2.000,00', 0.5)).toBe('-R$ 1.000,00');
  expect(parteDoValor('25', 0.5)).toBe('13');
  expect(parteDoValor('R$ 1.234,56', 0)).toBe('R$ 0,00');
  expect(parteDoValor('R$ 1.234,56', 1)).toBe('R$ 1.234,56');
});

const numero = (valor: string) => (
  <TemaProvider>
    <Contado chave="Teste" valor={valor} />
  </TemaProvider>
);
test('conta na primeira vez e termina no valor certo; depois, só troca', async () => {
  const tela = await render(numero('R$ 1.234,56'));
  expect(await screen.findByText('R$ 0,00')).toBeTruthy();
  expect(await screen.findByText('R$ 1.234,56', {}, { timeout: 2000 })).toBeTruthy();
  await tela.rerender(numero('R$ 2.000,00'));
  expect(screen.getByText('R$ 2.000,00')).toBeTruthy();
  await tela.unmount();
  await render(numero('R$ 3.000,00'));
  expect(await screen.findByText('R$ 3.000,00')).toBeTruthy();
  await act(async () => undefined);
});

test('a espera própria só aparece carregando: erro continua sendo erro', async () => {
  const em = (q: object) => (
    <TemaProvider>
      <Consulta consulta={{ data: undefined, error: null, fetchStatus: 'fetching', ...q } as UseQueryResult<string>} espera={<Texto>guardando o lugar</Texto>}>
        {(d) => <Texto>{d}</Texto>}
      </Consulta>
    </TemaProvider>
  );
  const tela = await render(em({}));
  expect(await screen.findByText('guardando o lugar')).toBeTruthy();
  await tela.rerender(em({ error: new Error('x'), fetchStatus: 'idle' }));
  expect(screen.queryByText('guardando o lugar')).toBeNull();
  expect(screen.getByText('Não foi possível carregar')).toBeTruthy();
});
