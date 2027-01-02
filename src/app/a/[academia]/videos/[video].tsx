import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { linkDoVideo, nomeOrigem, useVideos } from '@/dados/videos';
import { FaixasDoVideo, Tocador } from '@/telas/Videos';
import { espaco } from '@/tema/tokens';
import { Cartao, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Mensagem } from '@/ui/Estados';
import { Pencil, SquarePlay } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';
import { Confirmacao } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

export default function VerVideo() {
  const { video: id } = useLocalSearchParams<{ video: string }>();
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const { executar, executando } = useAcao();
  const [apagar, setApagar] = useState(false);
  const videos = useVideos(academia.id);
  const v = videos.data?.videos.find((x) => x.id === id);
  const base = `/a/${academia.id}/videos`;
  return (
    <Pagina titulo={v?.titulo ?? 'Vídeo'} voltarPara={base}>
      <Consulta consulta={videos}>
        {(d) =>
          !v ? (
            <Cartao semPreenchimento>
              <Mensagem icone={SquarePlay} titulo="Este vídeo não está disponível" texto="Ele pode ter saído do ar ou ser de outro nível." acao={{ titulo: 'Ver os vídeos', aoTocar: () => router.replace(base as Href) }} />
            </Cartao>
          ) : (
            <>
              <Tocador key={`${v.codigo}${v.em_pe}`} video={v} titulo={v.titulo} />
              <View style={{ gap: espaco.xxs }}>
                <Texto variante="rotulo">{v.assunto}</Texto>
                <FaixasDoVideo faixas={v.faixas} todas={v.para_todos} />
              </View>
              {v.descricao && <Texto>{v.descricao}</Texto>}
              {!v.publicado_em && (
                <View style={{ flexDirection: 'row' }}>
                  <Selo titulo="Rascunho: só quem publica vê" tom="alerta" />
                </View>
              )}
              {d.equipe && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
                  {pode('videos.publicar') && <Botao titulo="Editar" icone={Pencil} variante="secundario" aoTocar={() => router.push(`${base}/publicar?id=${v.id}` as Href)} />}
                  <Botao titulo={`Abrir no ${nomeOrigem[v.origem]}`} variante="secundario" aoTocar={() => void Linking.openURL(linkDoVideo(v))} />
                  {pode('videos.publicar') && <Botao titulo="Apagar" variante="discreto" carregando={executando} aoTocar={() => setApagar(true)} />}
                </View>
              )}
              <Confirmacao
                aberta={apagar}
                titulo="Apagar este vídeo?"
                texto={`Ele sai da lista para todos. No ${nomeOrigem[v.origem]}, continua como está.`}
                acao="Apagar vídeo"
                aoFechar={() => setApagar(false)}
                aoConfirmar={() => {
                  setApagar(false);
                  void executar(() => chamar('apagar_video', { p_video: v.id }), { sucesso: 'Vídeo apagado.' }).then((ok) => ok && router.replace(base as Href));
                }}
              />
            </>
          )
        }
      </Consulta>
    </Pagina>
  );
}
