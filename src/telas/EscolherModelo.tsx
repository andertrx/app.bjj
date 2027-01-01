import { useState } from 'react';
import { View } from 'react-native';

import { reais } from '@/dados/financeiro';
import { mostrarModelo, type NoCarrinho, type Variacao } from '@/dados/loja';
import { espaco } from '@/tema/tokens';
import { Botao } from '@/ui/Botao';
import { Filtro } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';
import { Quantidade } from './Loja';

/** Cor, tamanho e quantidade. Serve para a família e para o balcão. */
export function EscolherModelo({ nome, variacoes, noCarrinho, aoPor }: { nome: string; variacoes: Variacao[]; noCarrinho: NoCarrinho[]; aoPor: (i: NoCarrinho) => void }) {
  const cores = [...new Set(variacoes.map((v) => v.cor))];
  const comEstoque = variacoes.find((v) => v.livre > 0) ?? variacoes[0];
  const [cor, setCor] = useState(comEstoque.cor);
  const [id, setId] = useState<string | null>(variacoes.length === 1 ? comEstoque.id : null);
  const [quantidade, setQuantidade] = useState(1);
  const [erro, setErro] = useState(false);
  const daCor = variacoes.filter((v) => v.cor === cor);
  const unico = daCor.length === 1 ? daCor[0] : undefined;
  const v = unico ?? daCor.find((x) => x.id === id);
  const resta = v ? v.livre - (noCarrinho.find((i) => i.variacao === v.id)?.quantidade ?? 0) : 0;
  const q = Math.max(1, Math.min(quantidade, resta));
  return (
    <View style={{ gap: espaco.md }}>
      {cores.length > 1 && (
        <View style={{ gap: espaco.xs }}>
          <Texto variante="rotulo">Cor</Texto>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
            {cores.map((c) => (
              <Filtro key={c} titulo={c || 'Sem cor'} ativo={c === cor} aoMudar={() => { setCor(c); setId(daCor.length ? (variacoes.find((x) => x.cor === c && x.tamanho === v?.tamanho)?.id ?? null) : null); }} />
            ))}
          </View>
        </View>
      )}
      {(daCor.length > 1 || daCor[0]?.tamanho) && (
        <View style={{ gap: espaco.xs }}>
          <Texto variante="rotulo">Tamanho</Texto>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
            {daCor.map((x) => (
              <Filtro key={x.id} titulo={`${x.tamanho || 'Único'}${x.livre > 0 ? '' : ', acabou'}`} ativo={x.id === v?.id} aoMudar={() => { setId(x.id); setErro(false); }} />
            ))}
          </View>
        </View>
      )}
      {v && (
        <View>
          <Texto variante="subtitulo">{reais(v.preco)}</Texto>
          {v.livre < 1 ? (
            <Texto cor="perigo">Acabou. Pergunte na recepção quando chega.</Texto>
          ) : resta < 1 ? (
            <Texto cor="textoSuave">Todas as peças disponíveis já estão no carrinho.</Texto>
          ) : v.livre <= 3 ? (
            <Texto cor="alerta">{v.livre === 1 ? 'Última peça' : `Últimas ${v.livre} peças`}</Texto>
          ) : null}
        </View>
      )}
      {erro && !v && (
        <Texto cor="perigo" role="alert">
          Escolha o tamanho.
        </Texto>
      )}
      {(!v || resta > 0) && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco.sm }}>
          {v && <Quantidade nome={nome} valor={q} maximo={resta} aoMudar={setQuantidade} />}
          <View style={{ flexGrow: 1 }}>
            <Botao
              titulo="Pôr no carrinho"
              rotulo={v && mostrarModelo(v) ? `Pôr no carrinho: ${nome}, ${mostrarModelo(v)}` : 'Pôr no carrinho'}
              largo
              aoTocar={() => {
                if (!v) return setErro(true);
                aoPor({ variacao: v.id, nome, tamanho: v.tamanho, cor: v.cor, preco: v.preco, livre: v.livre, quantidade: q });
                setQuantidade(1);
              }}
            />
          </View>
        </View>
      )}
    </View>
  );
}
