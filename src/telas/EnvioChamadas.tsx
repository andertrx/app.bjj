import { useQueryClient } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Platform, View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { useComRede } from '@/dados/aparelho';
import { abrirFila, descartar, enviarFila, tentarDeNovo, useFila, type Pendente } from '@/dados/chamada';
import { useSessao } from '@/dados/Sessao';
import { useTema } from '@/tema/Tema';
import { espaco, raio } from '@/tema/tokens';
import { Botao } from '@/ui/Botao';
import { CircleAlert, WifiOff } from '@/ui/icones';
import { useAviso } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

const ESPERA = 10_000;

/** Envia as chamadas guardadas no aparelho: na hora, quando a internet volta e a cada poucos segundos. */
export function EnvioChamadas() {
  const { usuario } = useSessao();
  const cache = useQueryClient();
  const avisar = useAviso();
  const fila = useFila();
  const temFila = Object.values(fila).some((p) => !p.erro);

  useEffect(() => {
    if (usuario) void abrirFila(usuario);
  }, [usuario]);

  useEffect(() => {
    if (!temFila) return;
    const enviar = () =>
      void enviarFila(async (p, recusadas) => {
        await cache.invalidateQueries({ predicate: (q) => ['chamada', 'aula', 'agenda', 'presencas', 'presencas-dia', 'checkins'].includes(String(q.queryKey[0])) });
        if (recusadas.length > 0) avisar({ texto: recusadas.map((r) => `${r.nome}: ${r.motivo}`).join(' '), tom: 'perigo' });
        else if (p.encerrar) avisar({ texto: 'Chamada encerrada e salva.' });
      });
    enviar();
    const relogio = setInterval(enviar, ESPERA);
    const volta = AppState.addEventListener('change', (e) => e === 'active' && enviar());
    if (Platform.OS === 'web') window.addEventListener('online', enviar);
    return () => {
      clearInterval(relogio);
      volta.remove();
      if (Platform.OS === 'web') window.removeEventListener('online', enviar);
    };
  }, [temFila, fila, cache, avisar]);
  return null;
}

/** Diz o que ainda está só neste aparelho. */
export function SituacaoEnvio({ p }: { p: Pendente | undefined }) {
  const { cores } = useTema();
  const comRede = useComRede();
  if (!p && comRede) return null;
  const n = p ? Object.keys(p.marcas).length : 0;
  const guardado = p ? `${n > 0 ? `${n} ${n === 1 ? 'marcação guardada' : 'marcações guardadas'} neste aparelho` : 'O encerramento está guardado neste aparelho'}` : '';
  if (p?.erro)
    return (
      <View role="alert" style={{ gap: espaco.sm, padding: espaco.md, borderRadius: raio.md, backgroundColor: cores.perigoFundo }}>
        <View style={{ flexDirection: 'row', gap: espaco.sm }}>
          <CircleAlert size={20} color={cores.perigo} />
          <Texto variante="rotulo" cor="perigo" style={{ flex: 1 }}>
            {guardado}, mas o servidor não aceitou: {p.erro}
          </Texto>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
          <Botao titulo="Tentar de novo" variante="secundario" aoTocar={() => tentarDeNovo(p.aula)} />
          <Botao titulo="Descartar" variante="discreto" aoTocar={() => descartar(p.aula)} />
        </View>
      </View>
    );
  if (comRede) return null;
  return (
    <View role="status" style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.sm, padding: espaco.sm, paddingHorizontal: espaco.md, backgroundColor: cores.alertaFundo, borderRadius: raio.md }}>
      <WifiOff size={20} color={cores.alerta} />
      <Texto variante="rotulo" cor="alerta" style={{ flex: 1 }}>
        {p ? `Sem internet. ${guardado}. O envio acontece sozinho quando a conexão voltar.` : 'Sem internet. Você vê o que estava salvo no aparelho.'}
      </Texto>
    </View>
  );
}

/** No início: chamadas desta academia que ainda não chegaram ao servidor. */
export function AvisoChamadas() {
  const router = useRouter();
  const { academia } = useAcademia();
  const comRede = useComRede();
  const presas = Object.values(useFila()).filter((p) => p.academia === academia.id && (p.erro || !comRede));
  if (presas.length === 0) return <SituacaoEnvio p={undefined} />;
  return presas.map((p) => (
    <View key={p.aula} style={{ gap: espaco.xs }}>
      <SituacaoEnvio p={p} />
      <Botao titulo={`Abrir chamada de ${p.titulo}`} variante="secundario" aoTocar={() => router.push(`/a/${academia.id}/chamada/${p.aula}` as Href)} />
    </View>
  ));
}
