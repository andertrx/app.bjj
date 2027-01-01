import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { mostrarResultados, nomeTipo, quandoEvento, useCompeticoes, useEventos, vagasDoEvento, type Evento, type TipoEvento } from '@/dados/eventos';
import { reais } from '@/dados/financeiro';
import { mostrarData } from '@/dados/validar';
import { useTema } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { CalendarDays, GraduationCap, Trophy } from '@/ui/icones';
import { Secao } from '@/ui/Pagina';

const icone: Record<TipoEvento, typeof Trophy> = { seminario: GraduationCap, competicao: Trophy, encontro: CalendarDays };
const primeiro = (nome: string) => nome.split(' ')[0];

/** O que mais importa saber agora, em um selo só. */
function SeloEvento({ e }: { e: Evento }) {
  if (e.cancelado) return <Selo titulo="Cancelado" tom="perigo" />;
  if (!e.publicado) return <Selo titulo="Rascunho" tom="alerta" />;
  if (e.minhas.some((i) => i.pagamento === 'aberta')) return <Selo titulo="Falta pagar" tom="alerta" />;
  if (e.minhas.length > 0) return <Selo titulo={e.comecou ? 'Participou' : 'Inscrição feita'} tom="sucesso" />;
  return null;
}

export function ListaEventos({ lista }: { lista: Evento[] }) {
  const router = useRouter();
  const { cores } = useTema();
  const { academia } = useAcademia();
  return (
    <Cartao semPreenchimento>
      {lista.map((e, i) => {
        const Icone = icone[e.tipo];
        const resto = e.cancelado || e.comecou ? [] : [e.preco > 0 ? reais(e.preco) : 'De graça', ...(e.vagas !== null ? [vagasDoEvento(e)] : [])];
        const quem = e.minhas.length > 0 ? [e.minhas.map((m) => primeiro(m.nome)).join(' e ')] : [];
        return <Item key={e.id} titulo={e.titulo} detalhe={[quandoEvento(e), ...quem, ...resto].join('. ')} inicio={<Icone size={24} color={cores.destaqueTexto} aria-label={nomeTipo[e.tipo]} />} fim={<SeloEvento e={e} />} aoTocar={() => router.push(`/a/${academia.id}/eventos/${e.id}` as Href)} ultimo={i === lista.length - 1} />;
      })}
    </Cartao>
  );
}

/** Os próximos, no Início da família. Sem evento, não aparece. */
export function EventosNoInicio() {
  const router = useRouter();
  const { academia } = useAcademia();
  const proximos = useEventos(academia.id).data?.filter((e) => e.publicado && !e.acabou) ?? [];
  if (proximos.length === 0) return null;
  return (
    <Secao titulo="Eventos">
      <ListaEventos lista={proximos.slice(0, 2)} />
      <Botao titulo="Ver todos os eventos" variante="secundario" aoTocar={() => router.push(`/a/${academia.id}/eventos` as Href)} />
    </Secao>
  );
}

/** Medalhas e participações, na ficha. Sem resultado, não aparece. */
export function Competicoes({ aluno }: { aluno: string }) {
  const { cores } = useTema();
  const lista = useCompeticoes(aluno).data ?? [];
  if (lista.length === 0) return null;
  return (
    <Secao titulo="Competições">
      <Cartao semPreenchimento>
        {lista.map((c, i) => (
          <Item key={c.id} titulo={c.titulo} detalhe={`${mostrarData(c.data)}. ${mostrarResultados(c.resultados)}`} inicio={<View style={{ padding: espaco.xxs }}><Trophy size={22} color={cores.destaqueTexto} /></View>} ultimo={i === lista.length - 1} />
        ))}
      </Cartao>
    </Secao>
  );
}
