import { useState } from 'react';
import { View } from 'react-native';

import { lerDinheiro, mascaraDinheiro } from '@/dados/financeiro';
import { nomeCategoria, type Categoria, type Produto } from '@/dados/loja';
import { espaco } from '@/tema/tokens';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Filtro } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';

export type DadosProduto = { nome: string; descricao: string; categoria: Categoria; preco: number; avisar_em: number };

export function FormProduto({ inicial, acao, salvando, erro: erroDoServidor, aoSalvar }: { inicial?: Produto; acao: string; salvando: boolean; erro?: string; aoSalvar: (d: DadosProduto) => void }) {
  const [nome, setNome] = useState(inicial?.nome ?? '');
  const [descricao, setDescricao] = useState(inicial?.descricao ?? '');
  const [categoria, setCategoria] = useState<Categoria | undefined>(inicial?.categoria);
  const [preco, setPreco] = useState(inicial ? mascaraDinheiro(`${inicial.preco}`) : '');
  const [aviso, setAviso] = useState(`${inicial?.avisar_em ?? 2}`);
  const [erro, setErro] = useState<string>();
  const salvar = () => {
    if (nome.trim().length < 2) return setErro('Dê um nome ao produto.');
    if (!categoria) return setErro('Escolha o tipo.');
    if (lerDinheiro(preco) < 100) return setErro('Informe um preço a partir de R$ 1,00.');
    if (aviso === '' || Number(aviso) > 100) return setErro('O aviso de estoque vai de 0 a 100 peças.');
    setErro(undefined);
    aoSalvar({ nome, descricao, categoria, preco: lerDinheiro(preco), avisar_em: Number(aviso) });
  };
  const mostrar = erro ?? erroDoServidor;
  return (
    <>
      <Campo rotulo="Nome do produto" valor={nome} aoMudar={setNome} maxLength={80} placeholder="Ex.: Kimono trançado" />
      <View style={{ gap: espaco.xs }}>
        <Texto variante="rotulo">Tipo</Texto>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
          {(Object.keys(nomeCategoria) as Categoria[]).map((c) => (
            <Filtro key={c} titulo={nomeCategoria[c]} ativo={c === categoria} aoMudar={() => setCategoria(c)} />
          ))}
        </View>
      </View>
      <Campo rotulo="Preço (R$)" valor={preco} aoMudar={(v) => setPreco(mascaraDinheiro(v))} inputMode="numeric" placeholder="0,00" ajuda="Se algum tamanho custar diferente, você muda nele depois." />
      <Campo rotulo="Descrição (opcional)" valor={descricao} aoMudar={setDescricao} maxLength={1000} multiline placeholder="Material, marca, como escolher o tamanho" />
      <Campo rotulo="Avisar quando restar" valor={aviso} aoMudar={(v) => setAviso(v.replace(/\D/g, '').slice(0, 3))} inputMode="numeric" ajuda="Peças de cada tamanho e cor. A lista mostra o que está acabando." />
      {mostrar && (
        <Texto cor="perigo" role="alert">
          {mostrar}
        </Texto>
      )}
      <Botao titulo={acao} largo carregando={salvando} aoTocar={salvar} />
    </>
  );
}
