import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import type { Trilha } from '@/dados/graduacao';
import { useTema } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Cartao, Item } from '@/ui/Basicos';
import { BotaoIcone } from '@/ui/Botao';
import { Corda } from '@/ui/Corda';
import { Faixa, type DesenhoFaixa } from '@/ui/Faixa';
import { Minus, Plus } from '@/ui/icones';
import { Segmentado } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';

export const maiuscula = (s: string) => s.charAt(0).toLocaleUpperCase('pt-BR') + s.slice(1);

/** Amostra pequena, para listas. O nome vem ao lado, no texto. */
export function Amostra({ faixa: f }: { faixa: DesenhoFaixa }) {
  const { cores } = useTema();
  if (f.esporte === 'muay_thai')
    return (
      <View aria-hidden style={{ width: 52, height: 20, justifyContent: 'center' }}>
        <Corda desenho={f} altura={20} />
      </View>
    );
  return (
    <View aria-hidden style={{ width: 52, height: 20, flexDirection: 'row', borderRadius: 4, overflow: 'hidden', borderWidth: 1, borderColor: cores.bordaControle, backgroundColor: f.cor }}>
      {f.corAlternada && <View style={{ position: 'absolute', left: 10, width: 10, top: 0, bottom: 0, backgroundColor: f.corAlternada }} />}
      {f.corCentral && <View style={{ position: 'absolute', left: 0, right: 0, top: 6, height: 6, backgroundColor: f.corCentral }} />}
      <View style={{ position: 'absolute', right: f.esporte === 'judo' ? 0 : 8, width: 14, top: 0, bottom: 0, backgroundColor: f.corPonteira }} />
    </View>
  );
}

export function Contador({ rotulo, valor, maximo, aoMudar }: { rotulo: string; valor: number; maximo: number; aoMudar: (n: number) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.xs }}>
      <Texto variante="rotulo" style={{ flex: 1 }}>
        {rotulo}
      </Texto>
      <BotaoIcone icone={Minus} rotulo={`Diminuir ${rotulo.toLowerCase()}`} desativado={valor <= 0} aoTocar={() => aoMudar(valor - 1)} />
      <Texto variante="subtitulo" role="status" centro style={{ minWidth: 36 }}>
        {valor}
      </Texto>
      <BotaoIcone icone={Plus} rotulo={`Aumentar ${rotulo.toLowerCase()}`} desativado={valor >= maximo} aoTocar={() => aoMudar(valor + 1)} />
    </View>
  );
}

export type Escolha = { trilha: string; nivel: string | null; grau: number };

/** Trilha, faixa e graus, com o desenho mudando junto. */
export function EscolherFaixa({ trilhas, escolha, aoMudar }: { trilhas: Trilha[]; escolha: Escolha; aoMudar: (e: Escolha) => void }) {
  const { peca } = useAcademia();
  const trilha = trilhas.find((t) => t.id === escolha.trilha) ?? trilhas[0];
  const niveis = trilha?.niveis.filter((n) => n.ativo) ?? [];
  const nivel = niveis.find((n) => n.id === escolha.nivel);
  if (!trilha) return <Texto cor="textoSuave">{peca('Nenhuma faixa cadastrada. Cadastre em Ajustes, Faixas e exigências.')}</Texto>;
  return (
    <>
      {trilhas.length > 1 && <Segmentado rotulo="Trilha" opcoes={trilhas.map((t) => ({ valor: t.id, titulo: t.nome }))} valor={trilha.id} aoMudar={(t) => aoMudar({ trilha: t, nivel: null, grau: 0 })} />}
      {nivel && <Faixa desenho={nivel} graus={escolha.grau} />}
      {nivel && nivel.grausMaximo > 0 && <Contador rotulo="Graus" valor={escolha.grau} maximo={nivel.grausMaximo} aoMudar={(grau) => aoMudar({ ...escolha, grau })} />}
      <View role="radiogroup" aria-label={peca('Faixa')}>
        <Cartao semPreenchimento>
          {niveis.map((n, i) => (
            <Item key={n.id} titulo={maiuscula(n.nome)} inicio={<Amostra faixa={n} />} marcado={n.id === nivel?.id} aoTocar={() => aoMudar({ trilha: trilha.id, nivel: n.id, grau: 0 })} ultimo={i === niveis.length - 1} />
          ))}
        </Cartao>
      </View>
    </>
  );
}
