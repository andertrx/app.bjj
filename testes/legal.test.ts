import identidade from '@/dados/identidade.json';
import { documento, NOMES, pendencias, publicada, gerar, TIPOS } from '../scripts/legal';

test('o que está no banco é o que está em legal/', () => {
  const p = publicada();
  expect(gerar(p.versao)).toBe(p.sql);
});

test('rascunho avisa que é rascunho e nenhum campo some em silêncio', () => {
  for (const t of TIPOS) {
    const d = documento(t, 'rascunho-9');
    expect(d.texto).toMatch(/^Versão de rascunho/);
    expect(d.texto).not.toMatch(/\{\{|undefined|null/);
    expect(documento(t, '2027-03').texto).not.toMatch(/^Versão de rascunho/);
  }
});

test('enquanto faltar empresa ou revisão, o lançamento fica barrado', () => {
  const faltam = pendencias();
  for (const [campo, nome] of Object.entries(NOMES)) expect(faltam.join().includes(nome)).toBe(!identidade[campo as keyof typeof identidade]);
  expect(faltam.join()).not.toContain('o nome em app.json');
  expect(faltam.join()).toContain('advogado');
});
