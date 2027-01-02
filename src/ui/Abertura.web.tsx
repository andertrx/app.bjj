import { useEffect } from 'react';

// A tela em si está em `public/index.html`, para aparecer antes de o app chegar. Aqui só se decide quando ela fica e quando sai,
// assim o movimento segue sem recomeçar do código baixando até a primeira tela pronta.
let presas = 0;
let relogio: ReturnType<typeof setTimeout> | undefined;
const temTela = () => (document.getElementById('root')?.textContent ?? '').trim() !== '';

function avaliar() {
  clearTimeout(relogio);
  const tela = document.getElementById('abertura');
  if (!tela) return;
  if (presas > 0) {
    if (!tela.hidden && !tela.classList.contains('fora')) return;
    (window as { vestirAbertura?: () => void }).vestirAbertura?.();
    tela.classList.remove('fora');
    tela.hidden = false;
  } else if (!temTela()) relogio = setTimeout(avaliar, 40); // a parte do site que desenha a tela ainda está chegando
  else {
    tela.classList.add('fora');
    relogio = setTimeout(() => (tela.hidden = true), 280);
  }
}

/** Enquanto estiver na tela, a abertura fica por cima de tudo. */
export function Abertura() {
  useEffect(() => {
    presas += 1;
    avaliar();
    return () => {
      presas -= 1;
      avaliar();
    };
  }, []);
  return null;
}

/** O app já montou: a abertura sai assim que houver o que mostrar. */
export const useFimDaAbertura = () => useEffect(avaliar, []);
