import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import type { Nivel } from '@/dados/graduacao';
import { capaDoVideo, maisNovos, paraQuem, useVideos, type Endereco, type Video } from '@/dados/videos';
import { useTema } from '@/tema/Tema';
import { espaco, raio } from '@/tema/tokens';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Play, SquarePlay } from '@/ui/icones';
import { Secao } from '@/ui/Pagina';
import { Texto } from '@/ui/Texto';
import { Toque } from '@/ui/Toque';
import { Quadro } from './Quadro';

function Capa({ video, largura }: { video: Endereco; largura?: number }) {
  const { cores } = useTema();
  const [falhou, setFalhou] = useState(false);
  const url = falhou ? null : capaDoVideo(video);
  return (
    <View aria-hidden style={{ width: largura ?? '100%', aspectRatio: 16 / 9, borderRadius: largura ? raio.sm : 0, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: url ? '#000000' : cores.elevado }}>
      {url ? <Image source={url} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={0} onError={() => setFalhou(true)} /> : <SquarePlay size={largura ? 20 : 36} color={cores.textoSuave} />}
    </View>
  );
}

/** A capa. O vídeo só é pedido ao YouTube ou ao Vimeo depois do toque. */
export function Tocador({ video, titulo }: { video: Endereco; titulo: string }) {
  const [tocando, setTocando] = useState(false);
  return (
    <View style={{ width: '100%', maxWidth: video.em_pe ? 360 : undefined, alignSelf: 'center', aspectRatio: video.em_pe ? 9 / 16 : 16 / 9, borderRadius: raio.lg, overflow: 'hidden', backgroundColor: '#000000' }}>
      {tocando ? (
        <Quadro video={video} titulo={titulo} />
      ) : (
        <Toque onPress={() => setTocando(true)} aria-label={`Assistir ${titulo}`} style={{ flex: 1, justifyContent: 'center' }}>
          <Capa video={video} />
          <View style={{ position: 'absolute', alignSelf: 'center', width: 72, height: 72, borderRadius: raio.cheio, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000000cc', borderWidth: 2, borderColor: '#ffffff' }}>
            <Play size={32} color="#ffffff" fill="#ffffff" />
          </View>
        </Toque>
      )}
    </View>
  );
}

/** Um pedacinho de cada faixa, com as cores da academia, e os nomes. */
export function FaixasDoVideo({ faixas, todas }: { faixas: Nivel[]; todas: boolean }) {
  const { cores } = useTema();
  const unicas = faixas.filter((f, i) => faixas.findIndex((x) => x.nome === f.nome && x.cor === f.cor) === i);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco.xxs }}>
      {!todas &&
        unicas.slice(0, 6).map((f) => (
          <View key={f.id} aria-hidden style={{ width: 24, height: 10, borderRadius: 2, borderWidth: 1, borderColor: cores.bordaControle, backgroundColor: f.cor, justifyContent: 'center', overflow: 'hidden' }}>
            {f.corCentral && <View style={{ height: 3, backgroundColor: f.corCentral }} />}
          </View>
        ))}
      <Texto variante="legenda" cor="textoSuave" style={{ flexShrink: 1 }}>
        {paraQuem({ faixas, para_todos: todas })}
      </Texto>
    </View>
  );
}

export function CartaoVideo({ v, nomes }: { v: Video; nomes?: string }) {
  const { cores } = useTema();
  const router = useRouter();
  const { academia } = useAcademia();
  return (
    <Toque
      onPress={() => router.push(`/a/${academia.id}/videos/${v.id}` as Href)}
      aria-label={[v.titulo, v.publicado_em ? null : 'Rascunho', paraQuem(v), nomes].filter(Boolean).join('. ')}
      fundoSobre={cores.elevado}
      style={{ flexGrow: 1, flexBasis: 220, maxWidth: 340, borderRadius: raio.lg, borderWidth: 1, borderColor: cores.borda, backgroundColor: cores.superficie, overflow: 'hidden' }}>
      <Capa video={v} />
      <View style={{ padding: espaco.sm, gap: espaco.xxs }}>
        <Texto variante="destaque" numberOfLines={2}>
          {v.titulo}
        </Texto>
        {nomes ? (
          <Texto variante="legenda" cor="textoSuave">
            {nomes}
          </Texto>
        ) : (
          <FaixasDoVideo faixas={v.faixas} todas={v.para_todos} />
        )}
        {!v.publicado_em && (
          <View style={{ flexDirection: 'row' }}>
            <Selo titulo="Rascunho" tom="alerta" />
          </View>
        )}
      </View>
    </Toque>
  );
}

/** Os últimos publicados para a faixa de quem treina. Sem vídeo, não aparece. */
export function VideosNoInicio() {
  const router = useRouter();
  const { academia } = useAcademia();
  const d = useVideos(academia.id).data;
  const meus = d?.videos.filter((v) => v.para.length > 0) ?? [];
  const lista = maisNovos(meus, 3);
  if (!d || lista.length === 0) return null;
  const ir = (x = '') => router.push(`/a/${academia.id}/videos${x}` as Href);
  return (
    <Secao titulo="Vídeos para estudar">
      <Cartao semPreenchimento>
        {lista.map((v, i) => (
          <Item key={v.id} titulo={v.titulo} detalhe={v.assunto} inicio={<Capa video={v} largura={80} />} aoTocar={() => ir(`/${v.id}`)} ultimo={i === lista.length - 1} />
        ))}
      </Cartao>
      <Botao titulo="Ver todos os vídeos" variante="secundario" aoTocar={() => ir()} />
    </Secao>
  );
}
