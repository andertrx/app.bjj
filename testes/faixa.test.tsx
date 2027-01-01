import { render, screen } from '@testing-library/react-native';

import { adulto } from '@/galeria/demonstracao';
import { TemaProvider } from '@/tema/Tema';
import { iniciais } from '@/ui/Basicos';
import { descreverFaixa, Faixa } from '@/ui/Faixa';

const abrir = async (graus: number, progresso?: number) => {
  await render(
    <TemaProvider>
      <Faixa desenho={adulto[1]} graus={graus} progresso={progresso} />
    </TemaProvider>,
  );
  await screen.findByLabelText(/^Faixa azul/);
};
const contar = (id: string) => screen.queryAllByTestId(id, { includeHiddenElements: true }).length;

test('mostra os graus conquistados e o próximo em andamento', async () => {
  await abrir(2, 0.5);
  expect(contar('grau')).toBe(2);
  expect(contar('proximo-grau')).toBe(1);
  expect(screen.getByLabelText('Faixa azul, 2 graus')).toBeTruthy();
});

test('nunca desenha mais graus do que a faixa permite', async () => {
  await abrir(9, 0.5);
  expect(contar('grau')).toBe(4);
  expect(contar('proximo-grau')).toBe(0);
});

test('descreve a faixa para o leitor de tela', () => {
  const d = { nome: 'branca', grausMaximo: 4 };
  expect(descreverFaixa(d, 0)).toBe('Faixa branca, sem graus');
  expect(descreverFaixa(d, 1)).toBe('Faixa branca, 1 grau');
  expect(descreverFaixa({ nome: 'coral', grausMaximo: 0 }, 0)).toBe('Faixa coral');
});

test('iniciais aguentam nomes incomuns', () => {
  expect(iniciais('Ana')).toBe('A');
  expect(iniciais('  joão   da silva ')).toBe('JS');
  expect(iniciais('')).toBe('?');
});
