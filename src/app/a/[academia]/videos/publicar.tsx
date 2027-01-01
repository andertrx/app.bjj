import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { useTrilhas, type Trilha } from '@/dados/graduacao';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { assuntos, lerLink, linkDoVideo, nomeOrigem, useVideos, type Video } from '@/dados/videos';
import { Tocador } from '@/telas/Videos';
import { espaco } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { Mensagem, SemPermissao } from '@/ui/Estados';
import { SquarePlay } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Filtro, Interruptor } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';

function Formulario({ v, outros, trilhas }: { v?: Video; outros: Video[]; trilhas: Trilha[] }) {
  const router = useRouter();
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [link, setLink] = useState(v ? linkDoVideo(v) : '');
  const [titulo, setTitulo] = useState(v?.titulo ?? '');
  const [assunto, setAssunto] = useState(v?.assunto ?? '');
  const [descricao, setDescricao] = useState(v?.descricao ?? '');
  const [todos, setTodos] = useState(v?.para_todos ?? false);
  const [niveis, setNiveis] = useState<string[]>(v?.faixas.map((f) => f.id) ?? []);
  const [publicado, setPublicado] = useState(v ? v.publicado_em !== null : true);
  const [erro, setErro] = useState<string>();
  const usados = assuntos(outros);
  const endereco = lerLink(link);
  const repetido = endereco && outros.find((x) => x.id !== v?.id && x.origem === endereco.origem && x.codigo === endereco.codigo);
  const salvar = async () => {
    if (!endereco) return setErro('Cole o link de um vídeo do YouTube ou do Vimeo.');
    if (repetido) return setErro(`Este vídeo já está cadastrado como “${repetido.titulo}”.`);
    if (titulo.trim().length < 2) return setErro('Dê um título ao vídeo.');
    if (assunto.trim().length < 2) return setErro('Informe o assunto.');
    if (!todos && niveis.length === 0) return setErro('Escolha as faixas, ou libere para todas.');
    setErro(undefined);
    let id = '';
    const ok = await executar(async () => void (id = await chamar<string>('salvar_video', { p_academia: academia.id, p_video: v?.id ?? null, p: { ...endereco, titulo, assunto, descricao, para_todos: todos, niveis, publicado } })), { sucesso: publicado ? 'Vídeo publicado.' : 'Rascunho salvo.', aoErro: setErro });
    if (ok) router.replace(`/a/${academia.id}/videos/${id}` as Href);
  };
  return (
    <>
      <Campo rotulo="Link do vídeo" valor={link} aoMudar={setLink} inputMode="url" autoCapitalize="none" autoCorrect={false} maxLength={300} placeholder="Cole aqui o link do YouTube ou do Vimeo" erro={link.trim() && !endereco ? 'Não reconhecemos este link. Use o botão Compartilhar do vídeo e copie de lá.' : undefined} ajuda="No YouTube, deixe como “não listado”: não aparece nas buscas, mas quem tiver o link consegue abrir. Vídeo “privado” não toca aqui." />
      {endereco && (
        <View style={{ gap: espaco.xs }}>
          <Tocador key={JSON.stringify(endereco)} video={endereco} titulo={titulo.trim() || 'o vídeo'} />
          <Texto variante="legenda" cor="textoSuave">
            Toque para conferir. Se não abrir aqui, permita a incorporação nas configurações do vídeo no {nomeOrigem[endereco.origem]}.
          </Texto>
        </View>
      )}
      <Campo rotulo="Título" valor={titulo} aoMudar={setTitulo} maxLength={100} placeholder="Ex.: Raspagem de gancho" />
      <Campo rotulo="Assunto" valor={assunto} aoMudar={setAssunto} maxLength={40} placeholder="Ex.: Raspagem" ajuda="Os vídeos aparecem agrupados por assunto." />
      {usados.length > 0 && (
        <View role="group" aria-label="Assuntos já usados" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
          {usados.map((a) => (
            <Filtro key={a} titulo={a} ativo={a.toLowerCase() === assunto.trim().toLowerCase()} aoMudar={(sim) => setAssunto(sim ? a : '')} />
          ))}
        </View>
      )}
      <Campo rotulo="Descrição (opcional)" valor={descricao} aoMudar={setDescricao} maxLength={1000} multiline placeholder="O que observar, erros comuns" />
      <Secao titulo="Quem pode ver" texto={todos ? undefined : 'Quem já passou por essas faixas também vê.'}>
        <Cartao>
          <Interruptor titulo="Todas as faixas" descricao="Qualquer aluno ativo assiste" ligado={todos} aoMudar={setTodos} />
          {!todos &&
            trilhas.map((t) => (
              <View key={t.id} role="group" aria-label={t.nome} style={{ gap: espaco.xs }}>
                <Texto variante="rotulo">{t.nome}</Texto>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
                  {t.niveis
                    .filter((n) => n.ativo || niveis.includes(n.id))
                    .map((n) => (
                      <Filtro key={n.id} titulo={n.nome} rotulo={`${n.nome}, ${t.nome}`} ativo={niveis.includes(n.id)} aoMudar={(sim) => setNiveis(sim ? [...niveis, n.id] : niveis.filter((x) => x !== n.id))} />
                    ))}
                </View>
              </View>
            ))}
        </Cartao>
      </Secao>
      <Cartao>
        <Interruptor titulo="Publicar" descricao={publicado ? 'Aparece para os alunos ao salvar' : 'Fica como rascunho, só para quem publica'} ligado={publicado} aoMudar={setPublicado} />
      </Cartao>
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <Botao titulo="Salvar vídeo" largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}

export default function PublicarVideo() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const videos = useVideos(academia.id);
  const trilhas = useTrilhas(academia.id);
  const base = `/a/${academia.id}`;
  if (!pode('videos.publicar')) return <SemPermissao voltar={() => router.replace(base as Href)} />;
  return (
    <Pagina estreita titulo={id ? 'Editar vídeo' : 'Novo vídeo'} voltarPara={`${base}/videos${id ? `/${id}` : ''}`}>
      <Consulta consulta={videos}>
        {(d) => (
          <Consulta consulta={trilhas}>
            {(t) => {
              const v = d.videos.find((x) => x.id === id);
              return id && !v ? <Mensagem icone={SquarePlay} titulo="Vídeo não encontrado" texto="Ele pode ter sido apagado." /> : <Formulario key={id ?? 'novo'} v={v} outros={d.videos} trilhas={t} />;
            }}
          </Consulta>
        )}
      </Consulta>
    </Pagina>
  );
}
