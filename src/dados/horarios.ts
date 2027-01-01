export type Horario = { dia: number; hora: string; duracao: number };
/** Como a pessoa pensa: "segunda e quarta, às 19h, uma hora". */
export type Bloco = { dias: number[]; hora: string; duracao: string };

export const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
/** Segunda primeiro, domingo por último. */
export const ORDEM = [1, 2, 3, 4, 5, 6, 0];
const posicao = (d: number) => ORDEM.indexOf(d);

export function juntarBlocos(horarios: Horario[]): Bloco[] {
  const blocos = new Map<string, Bloco>();
  for (const h of [...horarios].sort((a, b) => posicao(a.dia) - posicao(b.dia) || a.hora.localeCompare(b.hora))) {
    const chave = `${h.hora}|${h.duracao}`;
    const b = blocos.get(chave) ?? { dias: [], hora: h.hora, duracao: String(h.duracao) };
    b.dias.push(h.dia);
    blocos.set(chave, b);
  }
  return [...blocos.values()];
}
export const separarBlocos = (blocos: Bloco[]): Horario[] => blocos.flatMap((b) => b.dias.map((dia) => ({ dia, hora: b.hora, duracao: Number(b.duracao) })));
export const resumoHorarios = (h: Horario[]) =>
  juntarBlocos(h)
    .map((b) => `${b.dias.map((d) => DIAS_CURTOS[d]).join(', ')} ${b.hora}`)
    .join('; ');
