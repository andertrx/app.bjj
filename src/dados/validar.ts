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

const so = (v: string) => v.replace(/\D/g, '');

export function cpfValido(entrada: string): boolean {
  const c = so(entrada);
  if (c.length !== 11 || /^(.)\1+$/.test(c)) return false;
  return [9, 10].every((n) => {
    const soma = [...c.slice(0, n)].reduce((s, d, i) => s + Number(d) * (n + 1 - i), 0);
    return ((soma * 10) % 11) % 10 === Number(c[n]);
  });
}

/** Máscaras: servem tanto enquanto a pessoa digita quanto para mostrar. */
export const mascaraCpf = (v: string) =>
  so(v)
    .slice(0, 11)
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3}\.\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/, '$1-$2');

export function mascaraTelefone(v: string): string {
  let n = so(v);
  if (n.length > 11 && n.startsWith('55')) n = n.slice(2);
  n = n.slice(0, 11);
  if (n.length <= 2) return n;
  const corte = n.length > 10 ? 7 : 6;
  return `(${n.slice(0, 2)}) ${n.slice(2, corte)}${n.length > corte ? `-${n.slice(corte)}` : ''}`;
}
export const telefoneValido = (v: string) => [10, 11].includes(so(v).length);

export const mascaraData = (v: string) =>
  so(v)
    .slice(0, 8)
    .replace(/^(\d{2})(\d)/, '$1/$2')
    .replace(/^(\d{2}\/\d{2})(\d)/, '$1/$2');

/** 31/12/2020 vira 2020-12-31. Data que não existe vira nulo. */
export function lerData(v: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v);
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso) && Number(m[3]) > 1900 ? iso : null;
}
export const mascaraHora = (v: string) =>
  so(v)
    .slice(0, 4)
    .replace(/^(\d{2})(\d)/, '$1:$2');
export const horaValida = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

/** Contas com datas sem hora, longe de problemas de fuso. */
export function somarDias(iso: string, dias: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
export const diaDaSemana = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
/** A semana começa na segunda. */
export const inicioDaSemana = (iso: string) => somarDias(iso, -((diaDaSemana(iso) + 6) % 7));

/** O mês em semanas de segunda a domingo. Nulo: dia de outro mês. */
export function semanasDoMes(iso: string): (string | null)[][] {
  const mes = iso.slice(0, 7);
  const semanas: (string | null)[][] = [];
  for (let d = inicioDaSemana(`${mes}-01`); semanas.length === 0 || d.slice(0, 7) === mes; d = somarDias(d, 7)) semanas.push(Array.from({ length: 7 }, (_, i) => somarDias(d, i)).map((x) => (x.startsWith(mes) ? x : null)));
  return semanas;
}
export function somarMeses(iso: string, n: number): string {
  const d = new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1 + n, 1));
  return d.toISOString().slice(0, 10);
}
export const nomeDoMes = (iso: string) => {
  const m = new Date(`${iso.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return m[0].toUpperCase() + m.slice(1);
};

export const mostrarData = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
export const hojeIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

/** "2027-01-31 19:05", no horário da academia. */
export const agoraIso = () => `${hojeIso()} ${new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(new Date())}`;

export function idade(nascimento: string, hoje = hojeIso()): number {
  return Number(hoje.slice(0, 4)) - Number(nascimento.slice(0, 4)) - (hoje.slice(5) < nascimento.slice(5) ? 1 : 0);
}
