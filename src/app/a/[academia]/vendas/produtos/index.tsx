import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { mostrarPreco, resumirEstoque, useCatalogo } from '@/dados/loja';
import { FotoProduto } from '@/telas/Loja';
import { espaco } from '@/tema/tokens';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { Mensagem, SemPermissao } from '@/ui/Estados';
import { Plus, Settings, ShoppingBag } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';

export default function Produtos() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const cuida = pode('loja.gerenciar');
  const [busca, setBusca] = useState('');
  const catalogo = useCatalogo(academia.id, cuida || pode('loja.vender'));
  const base = `/a/${academia.id}`;
  const novo = () => router.push(`${base}/vendas/produtos/novo` as Href);
  if (!cuida && !pode('loja.vender')) return <SemPermissao voltar={() => router.replace(base as Href)} />;
  return (
    <Pagina titulo="Produtos e estoque" voltarPara={`${base}/vendas`} acao={cuida && <Botao titulo="Novo produto" icone={Plus} aoTocar={novo} />}>
      <Consulta consulta={catalogo}>
        {(d) => {
          const b = busca.trim().toLowerCase();
          const lista = d.produtos.filter((p) => !b || p.nome.toLowerCase().includes(b) || p.variacoes.some((v) => v.codigo?.toLowerCase() === b));
          return (
            <>
              {cuida && (
                <Cartao semPreenchimento>
                  <Item titulo={d.aberta ? 'Loja aberta no app' : 'Loja fechada no app'} detalhe={d.aberta ? 'Alunos e famílias podem comprar' : 'Só a equipe vende, no balcão. Toque para abrir'} inicio={<Settings size={22} />} aoTocar={() => router.push(`${base}/ajustes/loja` as Href)} ultimo />
                </Cartao>
              )}
              {d.produtos.length > 6 && <Campo tipo="busca" rotulo="Nome ou código" valor={busca} aoMudar={setBusca} />}
              <Cartao semPreenchimento>
                {lista.length === 0 && (
                  <Mensagem
                    icone={ShoppingBag}
                    titulo={d.produtos.length === 0 ? 'Nenhum produto ainda' : 'Nada com esse nome'}
                    texto={d.produtos.length === 0 ? (cuida ? 'Cadastre kimonos, faixas e o que mais você vende.' : 'Peça para quem cuida do estoque cadastrar.') : 'Confira o nome ou o código.'}
                    acao={d.produtos.length === 0 && cuida ? { titulo: 'Cadastrar o primeiro', aoTocar: novo } : undefined}
                  />
                )}
                {lista.map((p, i) => {
                  const e = resumirEstoque(p);
                  return (
                    <Item
                      key={p.id}
                      titulo={p.nome}
                      detalhe={mostrarPreco(p.variacoes.length > 0 ? p.variacoes.map((v) => v.preco ?? p.preco) : [p.preco])}
                      inicio={<FotoProduto foto={p.foto} tamanho={44} />}
                      fim={<View style={{ paddingLeft: espaco.xs }}>{p.ativo ? <Selo titulo={e.texto} tom={e.tom} /> : <Selo titulo="Fora da loja" />}</View>}
                      aoTocar={() => router.push(`${base}/vendas/produtos/${p.id}` as Href)}
                      ultimo={i === lista.length - 1}
                    />
                  );
                })}
              </Cartao>
            </>
          );
        }}
      </Consulta>
    </Pagina>
  );
}
