import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { useAcademia } from '@/dados/Academia';
import { separarEventos, useEventos } from '@/dados/eventos';
import { ListaEventos } from '@/telas/Eventos';
import { useFormato } from '@/tema/Tema';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Mensagem } from '@/ui/Estados';
import { Plus, Ticket } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Texto } from '@/ui/Texto';

const POR_VEZ = 10;

export default function Eventos() {
  const router = useRouter();
  const { academia, pode, ehEquipe } = useAcademia();
  const celular = useFormato() === 'celular';
  const eventos = useEventos(academia.id);
  const [quantos, setQuantos] = useState(POR_VEZ);
  const cuida = pode('eventos.publicar');
  const base = `/a/${academia.id}`;
  const novo = () => router.push(`${base}/eventos/editar` as Href);
  return (
    <Pagina titulo="Eventos" texto="Seminários, encontros e competições." voltarPara={celular ? (ehEquipe ? `${base}/ajustes` : base) : undefined} acao={cuida && <Botao titulo="Novo evento" icone={Plus} aoTocar={novo} />}>
      <Consulta consulta={eventos}>
        {(lista) => {
          if (lista.length === 0)
            return (
              <Cartao semPreenchimento>
                <Mensagem icone={Ticket} titulo="Nenhum evento ainda" texto={cuida ? 'Crie um seminário, um encontro ou uma competição. As famílias se inscrevem pelo app.' : 'Quando a academia marcar um, ele aparece aqui.'} acao={cuida ? { titulo: 'Criar o primeiro', aoTocar: novo } : undefined} />
              </Cartao>
            );
          const { rascunhos, proximos, anteriores } = separarEventos(lista);
          return (
            <>
              {rascunhos.length > 0 && (
                <Secao titulo="Rascunhos">
                  <ListaEventos lista={rascunhos} />
                </Secao>
              )}
              <Secao titulo="Próximos">{proximos.length > 0 ? <ListaEventos lista={proximos} /> : <Texto cor="textoSuave">Nada marcado por enquanto.</Texto>}</Secao>
              {anteriores.length > 0 && (
                <Secao titulo="Já aconteceram">
                  <ListaEventos lista={anteriores.slice(0, quantos)} />
                  {anteriores.length > quantos && <Botao titulo="Ver mais" variante="secundario" aoTocar={() => setQuantos(quantos + POR_VEZ)} />}
                </Secao>
              )}
            </>
          );
        }}
      </Consulta>
    </Pagina>
  );
}
