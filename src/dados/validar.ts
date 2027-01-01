export const emailValido = (e: string) => /^\S+@\S+\.\S+$/.test(e.trim());

/** Tira pontuação e padroniza. O CNPJ novo aceita letras nas 12 primeiras posições. */
export const limparCnpj = (c: string) => c.replace(/[^0-9a-z]/gi, '').toUpperCase();

export function cnpjValido(entrada: string): boolean {
  const c = limparCnpj(entrada);
  if (!/^[0-9A-Z]{12}\d{2}$/.test(c) || /^(.)\1+$/.test(c)) return false;
  const digito = (base: string) => {
    let peso = 2;
    let soma = 0;
    for (let i = base.length - 1; i >= 0; i--) {
      soma += (base.charCodeAt(i) - 48) * peso;
      peso = peso === 9 ? 2 : peso + 1;
    }
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const d1 = digito(c.slice(0, 12));
  return c.endsWith(`${d1}${digito(c.slice(0, 12) + d1)}`);
}

export function formatarCnpj(c: string): string {
  return c.length === 14 ? `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}` : c;
}
