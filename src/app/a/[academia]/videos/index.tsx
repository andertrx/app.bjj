import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { assuntos, useVideos } from '@/dados/videos';
import { CartaoVideo } from '@/telas/Videos';
import { useFormato } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { Mensagem } from '@/ui/Estados';
import { Plus, SquarePlay } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Filtro } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';

const simples = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const primeiro = (nome: string) => nome.split(' ')[0];

export default function Videos() {
  const router = useRouter();
  const { academia, pode, ehEquipe } = useAcademia();
  const celular = useFormato() === 'celular';
  const videos = useVideos(academia.id);
  const [pessoa, setPessoa] = useState<string | null>(null);
  const [assunto, setAssunto] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const publica = pode('videos.publicar');
  const base = `/a/${academia.id}`;
  const novo = () => router.push(`${base}/videos/publicar` as Href);
  return (
    <Pagina titulo="Vídeos" texto={ehEquipe ? undefined : 'Para estudar entre um treino e outro. Novos vídeos aparecem conforme a faixa.'} voltarPara={celular ? (ehEquipe ? `${base}/ajustes` : base) : undefined} acao={publica && <Botao titulo="Novo vídeo" icone={Plus} aoTocar={novo} />}>
      <Consulta consulta={videos}>
        {(d) => {
          const familia = !d.equipe;
          const varios = familia && d.pessoas.length > 1;
          if (d.videos.length === 0) {
            const parada = familia && d.pessoas.length > 0 && d.pessoas.every((p) => !p.ativo);
            return (
              <Cartao semPreenchimento>
                <Mensagem
                  icone={SquarePlay}
                  titulo={parada ? 'Vídeos para quem está treinando' : 'Nenhum vídeo ainda'}
                  texto={parada ? 'Eles voltam quando a matrícula estiver ativa.' : publica ? 'Cole o link de um vídeo do YouTube ou do Vimeo e escolha as faixas que podem ver.' : 'Quando a academia publicar, eles aparecem aqui.'}
                  acao={publica ? { titulo: 'Cadastrar o primeiro', aoTocar: novo } : undefined}
                />
              </Cartao>
            );
          }
          const daPessoa = d.videos.filter((v) => !varios || !pessoa || v.para.includes(pessoa));
          const temas = assuntos(daPessoa);
          const tema = assunto && temas.includes(assunto) ? assunto : null;
          const lista = daPessoa.filter((v) => (!tema || v.assunto === tema) && simples(v.titulo).includes(simples(busca.trim())));
          const nomes = (para: string[]) => (varios && !pessoa ? `Para ${para.length === d.pessoas.length ? 'todos' : d.pessoas.filter((p) => para.includes(p.id)).map((p) => primeiro(p.nome)).join(' e ')}` : undefined);
          return (
            <>
              {varios && (
                <View role="group" aria-label="De quem" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
                  <Filtro titulo="Todos" ativo={!pessoa} aoMudar={() => setPessoa(null)} />
                  {d.pessoas.map((p) => (
                    <Filtro key={p.id} titulo={primeiro(p.nome)} ativo={pessoa === p.id} aoMudar={() => setPessoa(p.id)} />
                  ))}
                </View>
              )}
              {daPessoa.length > 8 && <Campo tipo="busca" rotulo="Procurar vídeo" valor={busca} aoMudar={setBusca} />}
              {temas.length > 1 && (
                <View role="group" aria-label="Assunto" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
                  <Filtro titulo="Todos os assuntos" ativo={!tema} aoMudar={() => setAssunto(null)} />
                  {temas.map((t) => (
                    <Filtro key={t} titulo={t} ativo={tema === t} aoMudar={() => setAssunto(t)} />
                  ))}
                </View>
              )}
              {lista.length === 0 && <Texto cor="textoSuave">{busca ? 'Nenhum vídeo com esse nome.' : 'Nenhum vídeo para essa pessoa ainda.'}</Texto>}
              {assuntos(lista).map((t) => (
                <Secao key={t} titulo={t}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
                    {lista
                      .filter((v) => v.assunto === t)
                      .map((v) => (
                        <CartaoVideo key={v.id} v={v} nomes={nomes(v.para)} />
                      ))}
                  </View>
                </Secao>
              ))}
            </>
          );
        }}
      </Consulta>
    </Pagina>
  );
}
