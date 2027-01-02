import { CircleAlert, Lock, WifiOff, type Icone as TipoIcone } from '@/ui/icones';
import { View } from 'react-native';

import { useTema } from '@/tema/Tema';
import { espaco, raio } from '@/tema/tokens';
import { Botao } from './Botao';
import { Texto } from './Texto';
import { Vista } from './animado';

type Acao = { titulo: string; aoTocar: () => void };

export function Mensagem({ icone: Icone, titulo, texto, acao }: { icone: TipoIcone; titulo: string; texto: string; acao?: Acao }) {
  const { cores } = useTema();
  return (
    <View style={{ alignItems: 'center', gap: espaco.xs, padding: espaco.xl }}>
      <View style={{ width: 60, height: 60, borderRadius: raio.cheio, backgroundColor: cores.elevado, alignItems: 'center', justifyContent: 'center', marginBottom: espaco.xs }}>
        <Icone size={26} color={cores.textoSuave} />
      </View>
      <Texto variante="subtitulo" centro>
        {titulo}
      </Texto>
      <Texto cor="textoSuave" centro style={{ maxWidth: 360 }}>
        {texto}
      </Texto>
      {acao && (
        <View style={{ marginTop: espaco.sm }}>
          <Botao titulo={acao.titulo} aoTocar={acao.aoTocar} variante="secundario" />
        </View>
      )}
    </View>
  );
}

export const Erro = ({ tentarDeNovo }: { tentarDeNovo: () => void }) => (
  <Mensagem icone={CircleAlert} titulo="Não foi possível carregar" texto="Algo falhou do nosso lado. Seus dados estão seguros." acao={{ titulo: 'Tentar de novo', aoTocar: tentarDeNovo }} />
);

export const SemPermissao = ({ voltar }: { voltar: () => void }) => (
  <Mensagem icone={Lock} titulo="Você não tem acesso a esta área" texto="Se precisar dela, peça ao responsável pela academia." acao={{ titulo: 'Voltar', aoTocar: voltar }} />
);

/** Aviso fixo no topo: a tela continua mostrando o último dado salvo. */
export function SemInternet({ atualizadoEm }: { atualizadoEm: string }) {
  const { cores } = useTema();
  return (
    <View role="status" style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.sm, padding: espaco.sm, paddingHorizontal: espaco.md, backgroundColor: cores.alertaFundo, borderRadius: raio.md }}>
      <WifiOff size={20} color={cores.alerta} />
      <Texto variante="rotulo" cor="alerta" style={{ flex: 1 }}>
        Sem internet. Mostrando os dados das {atualizadoEm}.
      </Texto>
    </View>
  );
}

const pulsar = { '0%': { opacity: 0.45 }, '50%': { opacity: 0.9 }, '100%': { opacity: 0.45 } };

export function Bloco({ largura, altura, redondo }: { largura: number | `${number}%`; altura: number; redondo?: boolean }) {
  const { cores, semMovimento } = useTema();
  return (
    <Vista
      style={[
        { width: largura, height: altura, borderRadius: redondo ? raio.cheio : raio.sm, backgroundColor: cores.elevado },
        !semMovimento && { animationName: pulsar, animationDuration: '1400ms', animationIterationCount: 'infinite', animationTimingFunction: 'ease-in-out' },
      ]}
    />
  );
}

export function CarregandoLista({ linhas = 3 }: { linhas?: number }) {
  return (
    <View role="status" aria-label="Carregando" aria-busy>
      {Array.from({ length: linhas }, (_, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.sm, padding: espaco.md }}>
          <Bloco largura={44} altura={44} redondo />
          <View style={{ flex: 1, gap: espaco.xs }}>
            <Bloco largura="62%" altura={14} />
            <Bloco largura="38%" altura={11} />
          </View>
        </View>
      ))}
    </View>
  );
}
