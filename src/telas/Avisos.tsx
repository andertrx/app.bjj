import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { mostrarQuando, useAvisos, useMarcar, type Aviso, type TipoAviso } from '@/dados/avisos';
import { useFormato, useTema } from '@/tema/Tema';
import { espaco, raio, TOQUE_MINIMO } from '@/tema/tokens';
import { Cartao, Item } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Award, Bell, CalendarX, Clock, Megaphone, ShoppingBag, Ticket, UserPlus, Wallet, type Icone } from '@/ui/icones';
import { Secao } from '@/ui/Pagina';
import { Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';
import { Toque } from '@/ui/Toque';

const icones: Record<TipoAviso, Icone> = { comunicado: Megaphone, aula: CalendarX, vaga: UserPlus, graduacao: Award, pagamento: Wallet, vencimento: Wallet, lembrete_aula: Clock, pedido: ShoppingBag, evento: Ticket, interessado: UserPlus };
const irPara: Partial<Record<TipoAviso, string>> = { aula: 'Ver agenda', vaga: 'Ver agenda', graduacao: 'Ver a ficha', pagamento: 'Ver pagamento', vencimento: 'Ver pagamento', lembrete_aula: 'Ver agenda', pedido: 'Ver o pedido', evento: 'Ver o evento', interessado: 'Ver interessados' };

/** No celular o sino fica ao lado do título; nas telas grandes, já está no topo do app. */
export const SinoNoTitulo = () => (useFormato() === 'celular' ? <Sino /> : null);

/** Atalho para os avisos, com a quantidade de novos. */
export function Sino() {
  const router = useRouter();
  const { cores } = useTema();
  const { academia } = useAcademia();
  const n = useAvisos(academia.id).data?.pages[0].nao_lidos ?? 0;
  return (
    <Toque
      onPress={() => router.push(`/a/${academia.id}/avisos` as Href)}
      aria-label={n === 0 ? 'Avisos' : `Avisos, ${n} ${n === 1 ? 'novo' : 'novos'}`}
      fundoSobre={cores.elevado}
      style={{ width: TOQUE_MINIMO + 4, height: TOQUE_MINIMO, borderRadius: raio.cheio, alignItems: 'center', justifyContent: 'center' }}>
      <View aria-hidden>
        <Bell size={22} color={cores.texto} />
        {n > 0 && (
          <View style={{ position: 'absolute', top: -8, left: 11, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: raio.cheio, alignItems: 'center', justifyContent: 'center', backgroundColor: cores.perigoSolido }}>
            <Texto variante="legenda" maxFontSizeMultiplier={1.2} style={{ color: '#ffffff', fontSize: 12, lineHeight: 16, letterSpacing: 0 }}>
              {n > 99 ? '99+' : n}
            </Texto>
          </View>
        )}
      </View>
    </Toque>
  );
}

/** Lista de avisos. Tocar abre o texto inteiro e marca como lido. */
export function ListaAvisos({ avisos }: { avisos: Aviso[] }) {
  const router = useRouter();
  const { cores } = useTema();
  const { academia } = useAcademia();
  const marcar = useMarcar(academia.id);
  const [aberto, setAberto] = useState<Aviso | null>(null);
  const [visivel, setVisivel] = useState(false);
  const abrir = (a: Aviso) => {
    setAberto(a);
    setVisivel(true);
    if (!a.lido_em) marcar(a.id);
  };
  return (
    <>
      <Cartao semPreenchimento>
        {avisos.map((a, i) => {
          const I = icones[a.tipo];
          return (
            <Item
              key={a.id}
              titulo={a.titulo}
              detalhe={`${mostrarQuando(a.criado_em)}\n${a.texto.replace(/\s+/g, ' ')}`}
              inicio={<I size={24} color={a.lido_em ? cores.textoSuave : cores.destaqueTexto} />}
              fim={a.lido_em ? undefined : <View role="img" aria-label="Novo" style={{ width: 10, height: 10, borderRadius: raio.cheio, backgroundColor: cores.destaqueTexto }} />}
              aoTocar={() => abrir(a)}
              ultimo={i === avisos.length - 1}
            />
          );
        })}
      </Cartao>
      <Folha aberta={visivel} titulo={aberto?.titulo ?? ''} aoFechar={() => setVisivel(false)}>
        {aberto && (
          <>
            <Texto selectable>{aberto.texto}</Texto>
            <Texto variante="rotulo" cor="textoSuave">
              {[aberto.por, mostrarQuando(aberto.criado_em)].filter(Boolean).join(', ')}
            </Texto>
            {aberto.destino && irPara[aberto.tipo] && (
              <Botao
                titulo={irPara[aberto.tipo]!}
                largo
                aoTocar={() => {
                  setVisivel(false);
                  router.push(`/a/${academia.id}/${aberto.destino}` as Href);
                }}
              />
            )}
          </>
        )}
      </Folha>
    </>
  );
}

/** No Início, só o que ainda não foi lido. O que foi aberto agora fica até sair da tela, para o texto não sumir da mão. */
export function AvisosNoInicio() {
  const router = useRouter();
  const { academia } = useAcademia();
  const dados = useAvisos(academia.id).data?.pages[0];
  const [vistos, setVistos] = useState<number[]>([]);
  const novos = dados?.avisos.filter((a) => !a.lido_em).map((a) => a.id) ?? [];
  if (novos.some((id) => !vistos.includes(id))) setVistos([...new Set([...vistos, ...novos])]);
  const lista = (dados?.avisos ?? []).filter((a) => vistos.includes(a.id)).slice(0, 2);
  if (lista.length === 0) return null;
  return (
    <Secao titulo="Avisos">
      <ListaAvisos avisos={lista} />
      {(dados?.nao_lidos ?? 0) > lista.filter((a) => !a.lido_em).length && <Botao titulo="Ver todos os avisos" variante="secundario" aoTocar={() => router.push(`/a/${academia.id}/avisos` as Href)} />}
    </Secao>
  );
}
