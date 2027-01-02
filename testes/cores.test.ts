import { contraste } from '@/tema/contraste';
import { criarCores, type Cores, type NomeTema } from '@/tema/tokens';

const temas: NomeTema[] = ['claro', 'escuro'];

// Varre matizes e luminosidades, mais os extremos que uma academia pode escolher.
function amostras(): string[] {
  const lista = ['#000000', '#ffffff', '#808080', '#ffff00', '#0000ff'];
  for (let h = 0; h < 360; h += 20)
    for (const l of [0.15, 0.35, 0.5, 0.7, 0.9]) {
      const a = 0.9 * Math.min(l, 1 - l);
      const canal = (n: number) => {
        const k = (n + h / 30) % 12;
        return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0');
      };
      lista.push(`#${canal(0)}${canal(8)}${canal(4)}`);
    }
  return lista;
}

describe.each(temas)('tema %s', (tema) => {
  const c = criarCores(tema, '#22b196');
  const pares: [keyof Cores, keyof Cores, number][] = [
    ...(['fundo', 'superficie', 'elevado'] as const).flatMap((f): [keyof Cores, keyof Cores, number][] => [
      ['texto', f, 4.5],
      ['textoSuave', f, 4.5],
    ]),
    ...(['sucesso', 'alerta', 'perigo', 'info'] as const).flatMap((t): [keyof Cores, keyof Cores, number][] => [
      [t, `${t}Fundo`, 4.5],
      [t, 'superficie', 4.5],
      [t, 'fundo', 4.5],
    ]),
    ['sobreSolido', 'solido', 4.5],
    ['solido', 'fundo', 3],
    ['bordaControle', 'superficie', 3],
    ['bordaControle', 'fundo', 3],
  ];
  test.each(pares)('%s sobre %s tem contraste de ao menos %s', (a, b, minimo) => {
    expect(contraste(c[a], c[b])).toBeGreaterThanOrEqual(minimo);
  });

  test('texto branco é legível no botão de perigo', () => {
    expect(contraste('#ffffff', c.perigoSolido)).toBeGreaterThanOrEqual(4.5);
  });

  test('qualquer cor de academia continua legível', () => {
    for (const cor of amostras()) {
      const k = criarCores(tema, cor);
      const medidas = {
        botao: contraste(k.sobreDestaque, k.destaque) >= 4.5,
        botaoNoFundo: contraste(k.destaque, k.fundo) >= 3 && contraste(k.destaque, k.superficie) >= 3,
        painel: contraste(k.sobrePainel, k.painelDe) >= 4.5 && contraste(k.sobrePainel, k.painelAte) >= 4.5,
        texto: [k.fundo, k.superficie, k.elevado, k.destaqueSuave].every((f) => contraste(k.destaqueTexto, f) >= 4.5),
      };
      expect({ cor, ...medidas }).toEqual({ cor, botao: true, botaoNoFundo: true, painel: true, texto: true });
    }
  });

  test('cor que já é legível não é alterada', () => {
    const legivel = tema === 'escuro' ? '#3dbda4' : '#0f6f5d';
    expect(criarCores(tema, legivel).destaque).toBe(legivel);
  });
});
