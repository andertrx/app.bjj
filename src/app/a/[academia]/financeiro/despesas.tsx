import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { abrirAnexo, anexarDespesa, escolherDocumento } from '@/dados/arquivos';
import { useCaixa, useDespesas, type Categoria, type Despesa, type DespesaFixa, type Despesas as Dados } from '@/dados/caixa';
import { lerDinheiro, mascaraDinheiro, nomeForma, reais, type Forma } from '@/dados/financeiro';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { hojeIso, lerData, mascaraData, mostrarData } from '@/dados/validar';
import { EscolherMes } from '@/telas/EscolherMes';
import { Linha } from '@/telas/Linha';
import { espaco } from '@/tema/tokens';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { FileUp, Plus } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Filtro, Interruptor } from '@/ui/Selecao';
import { Confirmacao, Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

const formas: Forma[] = ['pix', 'dinheiro', 'boleto', 'transferencia', 'cartao_credito', 'cartao_debito'];
const Erro = ({ texto }: { texto?: string }) =>
  texto ? (
    <Texto cor="perigo" role="alert">
      {texto}
    </Texto>
  ) : null;

function EscolherCategoria({ lista, valor, aoMudar }: { lista: Categoria[]; valor?: string; aoMudar: (id: string) => void }) {
  return (
    <View style={{ gap: espaco.xs }}>
      <Texto variante="rotulo">Categoria</Texto>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
        {lista
          .filter((c) => c.ativa || c.id === valor)
          .map((c) => (
            <Filtro key={c.id} titulo={c.nome} ativo={valor === c.id} aoMudar={() => aoMudar(c.id)} />
          ))}
      </View>
    </View>
  );
}

/** Serve para a despesa avulsa e para a que se repete todo mês. */
function Editar({ d, fixa, categorias, aoFechar }: { d: Despesa | null; fixa: DespesaFixa | null; categorias: Categoria[]; aoFechar: () => void }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const inicial = d ?? fixa;
  const nova = !inicial;
  const [descricao, setDescricao] = useState(inicial?.descricao ?? '');
  const [valor, setValor] = useState(inicial ? mascaraDinheiro(`${inicial.valor}`) : '');
  const [categoria, setCategoria] = useState(inicial?.categoria);
  const [repete, setRepete] = useState(fixa !== null);
  const [data, setData] = useState(mostrarData(d?.vencimento ?? hojeIso()));
  const [dia, setDia] = useState(fixa ? `${fixa.dia}` : '');
  const [ativa, setAtiva] = useState(fixa?.ativa ?? true);
  const [erro, setErro] = useState<string>();
  const salvar = async () => {
    const em = lerData(data);
    if (descricao.trim().length < 2) return setErro('Escreva o que é a despesa.');
    if (lerDinheiro(valor) < 1) return setErro('Informe o valor.');
    if (!categoria) return setErro('Escolha a categoria.');
    if (repete ? !(Number(dia) >= 1 && Number(dia) <= 28) : !em) return setErro(repete ? 'Escolha um dia de 1 a 28.' : 'Vencimento: use o formato dia/mês/ano.');
    setErro(undefined);
    const comum = { descricao, valor: lerDinheiro(valor), categoria };
    const ok = await executar(
      () => (repete ? chamar('salvar_despesa_fixa', { p_academia: academia.id, p_fixa: fixa?.id ?? null, p: { ...comum, dia: Number(dia), ativa } }) : chamar('salvar_despesa', { p_academia: academia.id, p_despesa: d?.id ?? null, p: { ...comum, vencimento: em } })),
      { sucesso: 'Despesa salva.', aoErro: setErro },
    );
    if (ok) aoFechar();
  };
  return (
    <>
      <Campo rotulo="Descrição" valor={descricao} aoMudar={setDescricao} maxLength={120} placeholder="Ex.: Conta de luz" />
      <Campo rotulo="Valor (R$)" valor={valor} aoMudar={(v) => setValor(mascaraDinheiro(v))} inputMode="numeric" placeholder="0,00" />
      <EscolherCategoria lista={categorias} valor={categoria} aoMudar={setCategoria} />
      {nova && <Interruptor titulo="Repetir todo mês" descricao="Aparece sozinha nos próximos meses" ligado={repete} aoMudar={setRepete} />}
      {repete ? <Campo rotulo="Dia do vencimento" valor={dia} aoMudar={(v) => setDia(v.replace(/\D/g, '').slice(0, 2))} inputMode="numeric" ajuda="De 1 a 28." /> : <Campo rotulo="Vencimento" valor={data} aoMudar={(v) => setData(mascaraData(v))} inputMode="numeric" placeholder="dd/mm/aaaa" />}
      {fixa && <Interruptor titulo="Continuar repetindo" descricao="Desligada, as próximas ainda não pagas saem da lista" ligado={ativa} aoMudar={setAtiva} />}
      {fixa && <Texto cor="textoSuave">A mudança vale para as que ainda vão vencer. As pagas e as vencidas ficam como estão.</Texto>}
      <Erro texto={erro} />
      <Botao titulo="Salvar despesa" largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}

function Pagar({ d, aoFechar }: { d: Despesa; aoFechar: () => void }) {
  const { academia, pode } = useAcademia();
  const { executar, executando } = useAcao();
  const caixa = useCaixa(academia.id, pode('caixa.operar'));
  const [forma, setForma] = useState<Forma>('pix');
  const [data, setData] = useState(mostrarData(hojeIso()));
  const [doCaixa, setDoCaixa] = useState(false);
  const [erro, setErro] = useState<string>();
  const em = lerData(data);
  const podeCaixa = Boolean(caixa.data?.aberto) && forma === 'dinheiro' && em === hojeIso();
  return (
    <>
      <Texto variante="destaque">
        {d.descricao}: {reais(d.valor)}
      </Texto>
      <View style={{ gap: espaco.xs }}>
        <Texto variante="rotulo">Como pagou</Texto>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
          {formas.map((f) => (
            <Filtro key={f} titulo={nomeForma[f]} ativo={forma === f} aoMudar={() => setForma(f)} />
          ))}
        </View>
      </View>
      <Campo rotulo="Data do pagamento" valor={data} aoMudar={(v) => setData(mascaraData(v))} inputMode="numeric" placeholder="dd/mm/aaaa" />
      {podeCaixa && <Interruptor titulo="Saiu do meu caixa" descricao="Desconta da gaveta que está aberta" ligado={doCaixa} aoMudar={setDoCaixa} />}
      <Erro texto={erro} />
      <Botao titulo="Confirmar pagamento" largo carregando={executando} aoTocar={() => (em ? void executar(() => chamar('pagar_despesa', { p_despesa: d.id, p_em: em, p_forma: forma, p_do_caixa: podeCaixa && doCaixa }), { sucesso: 'Despesa paga.', aoErro: setErro }).then((ok) => ok && aoFechar()) : setErro('Use o formato dia/mês/ano.'))} />
    </>
  );
}

function Ver({ d, edita, aoPagar, aoEditar, aoFechar }: { d: Despesa; edita: boolean; aoPagar: () => void; aoEditar: () => void; aoFechar: () => void }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [excluir, setExcluir] = useState(false);
  return (
    <>
      <Texto variante="numero">{reais(d.valor)}</Texto>
      <Linha rotulo="Categoria" valor={d.categoria_nome} />
      <Linha rotulo="Vencimento" valor={mostrarData(d.vencimento)} />
      {d.pago_em && <Linha rotulo="Pagamento" valor={`${mostrarData(d.pago_em)}, ${nomeForma[d.forma!]}`} />}
      {edita && (
        <>
          {!d.pago_em && <Botao titulo="Registrar pagamento" largo aoTocar={aoPagar} />}
          {d.anexo && <Botao titulo="Abrir anexo" variante="secundario" largo aoTocar={() => void executar(() => abrirAnexo(d.anexo!))} />}
          <Botao
            titulo={d.anexo ? 'Trocar anexo' : 'Anexar nota ou comprovante'}
            icone={FileUp}
            variante="secundario"
            largo
            carregando={executando}
            aoTocar={() =>
              void escolherDocumento()
                .then((a) => a && executar(() => anexarDespesa(academia.id, d.id, a), { sucesso: 'Anexo guardado.' }))
                .then((ok) => ok && aoFechar(), () => void executar(() => Promise.reject({ code: 'P0001', message: 'Use uma foto ou PDF de até 10 MB.' })))
            }
          />
          {d.pago_em ? (
            <Botao titulo="Desfazer pagamento" variante="discreto" largo aoTocar={() => void executar(() => chamar('desfazer_despesa', { p_despesa: d.id }), { sucesso: 'Pagamento desfeito.' }).then((ok) => ok && aoFechar())} />
          ) : (
            <>
              <Botao titulo="Editar" variante="secundario" largo aoTocar={aoEditar} />
              <Botao titulo="Excluir" variante="discreto" largo aoTocar={() => setExcluir(true)} />
            </>
          )}
        </>
      )}
      <Confirmacao
        aberta={excluir}
        titulo="Excluir despesa?"
        texto={d.fixa ? 'Sai só a deste mês. Para parar de repetir, edite em Despesas fixas.' : 'Ela sai da lista. A exclusão fica no histórico.'}
        acao="Excluir despesa"
        aoFechar={() => setExcluir(false)}
        aoConfirmar={() => {
          setExcluir(false);
          void executar(() => chamar('excluir_despesa', { p_despesa: d.id }), { sucesso: 'Despesa excluída.' }).then((ok) => ok && aoFechar());
        }}
      />
    </>
  );
}

function EditarCategoria({ c, aoFechar }: { c: Categoria | null; aoFechar: () => void }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [nome, setNome] = useState(c?.nome ?? '');
  const [ativa, setAtiva] = useState(c?.ativa ?? true);
  const [erro, setErro] = useState<string>();
  return (
    <>
      <Campo rotulo="Nome da categoria" valor={nome} aoMudar={setNome} maxLength={40} />
      {c && <Interruptor titulo="Em uso" descricao="Desligada, não aparece em novas despesas" ligado={ativa} aoMudar={setAtiva} />}
      <Erro texto={erro} />
      <Botao titulo="Salvar categoria" largo carregando={executando} aoTocar={() => (nome.trim().length < 2 ? setErro('Dê um nome à categoria.') : void executar(() => chamar('salvar_categoria_despesa', { p_academia: academia.id, p_categoria: c?.id ?? null, p_nome: nome, p_ativa: ativa }), { sucesso: 'Categoria salva.', aoErro: setErro }).then((ok) => ok && aoFechar()))} />
    </>
  );
}

type Aberta = { tipo: 'ver' | 'pagar'; d: Despesa } | { tipo: 'editar'; d: Despesa | null; fixa: DespesaFixa | null } | { tipo: 'categoria'; c: Categoria | null };
const titulos = { ver: '', pagar: 'Registrar pagamento', editar: 'Despesa', categoria: 'Categoria' };

function Conteudo({ dados, edita }: { dados: Dados; edita: boolean }) {
  const [folha, setFolha] = useState<Aberta | null>(null);
  const [verCategorias, setVerCategorias] = useState(false);
  const fechar = () => setFolha(null);
  const hoje = hojeIso();
  const soma = (l: Despesa[]) => l.reduce((n, d) => n + d.valor, 0);
  const grupos = [
    { titulo: 'Vencidas', itens: dados.despesas.filter((d) => !d.pago_em && d.vencimento < hoje) },
    { titulo: 'A pagar', itens: dados.despesas.filter((d) => !d.pago_em && d.vencimento >= hoje) },
    { titulo: 'Pagas', itens: dados.despesas.filter((d) => d.pago_em) },
  ].filter((g) => g.itens.length > 0);
  return (
    <>
      {edita && <Botao titulo="Nova despesa" icone={Plus} aoTocar={() => setFolha({ tipo: 'editar', d: null, fixa: null })} />}
      {grupos.length === 0 && (
        <Cartao>
          <Texto cor="textoSuave">Nenhuma despesa neste mês.</Texto>
        </Cartao>
      )}
      {grupos.map((g) => (
        <Secao key={g.titulo} titulo={`${g.titulo}: ${reais(soma(g.itens))}`}>
          <Cartao semPreenchimento>
            {g.itens.map((d, i) => (
              <Item key={d.id} titulo={d.descricao} detalhe={`${d.categoria_nome}. ${d.pago_em ? `Paga em ${mostrarData(d.pago_em)}` : `${d.vencimento < hoje ? 'Venceu' : 'Vence'} em ${mostrarData(d.vencimento)}`}${d.anexo ? '. Com anexo' : ''}`} fim={<Texto variante="destaque">{reais(d.valor)}</Texto>} aoTocar={() => setFolha({ tipo: 'ver', d })} ultimo={i === g.itens.length - 1} />
            ))}
          </Cartao>
        </Secao>
      ))}
      {dados.fixas.length > 0 && (
        <Secao titulo="Despesas fixas" texto="Repetem todo mês.">
          <Cartao semPreenchimento>
            {dados.fixas.map((f, i) => (
              <Item key={f.id} titulo={f.descricao} detalhe={`${reais(f.valor)}, todo dia ${f.dia}`} fim={f.ativa ? undefined : <Selo titulo="Parada" />} aoTocar={edita ? () => setFolha({ tipo: 'editar', d: null, fixa: f }) : undefined} ultimo={i === dados.fixas.length - 1} />
            ))}
          </Cartao>
        </Secao>
      )}
      {edita && !verCategorias && <Botao titulo="Editar categorias" variante="discreto" aoTocar={() => setVerCategorias(true)} />}
      {edita && verCategorias && (
        <Secao titulo="Categorias">
          <Cartao semPreenchimento>
            {dados.categorias.map((c, i) => (
              <Item key={c.id} titulo={c.nome} fim={c.ativa ? undefined : <Selo titulo="Fora de uso" />} aoTocar={() => setFolha({ tipo: 'categoria', c })} ultimo={i === dados.categorias.length - 1} />
            ))}
          </Cartao>
          <Botao titulo="Nova categoria" icone={Plus} variante="secundario" aoTocar={() => setFolha({ tipo: 'categoria', c: null })} />
        </Secao>
      )}
      <Folha aberta={folha !== null} titulo={folha ? (folha.tipo === 'ver' ? folha.d.descricao : titulos[folha.tipo]) : ''} aoFechar={fechar}>
        {folha?.tipo === 'ver' && <Ver d={folha.d} edita={edita} aoPagar={() => setFolha({ tipo: 'pagar', d: folha.d })} aoEditar={() => setFolha({ tipo: 'editar', d: folha.d, fixa: null })} aoFechar={fechar} />}
        {folha?.tipo === 'pagar' && <Pagar d={folha.d} aoFechar={fechar} />}
        {folha?.tipo === 'editar' && <Editar d={folha.d} fixa={folha.fixa} categorias={dados.categorias} aoFechar={fechar} />}
        {folha?.tipo === 'categoria' && <EditarCategoria c={folha.c} aoFechar={fechar} />}
      </Folha>
    </>
  );
}

export default function TelaDespesas() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const voltar = `/a/${academia.id}/financeiro`;
  const edita = pode('despesas.gerenciar');
  const ve = edita || pode('financeiro.ver');
  const [mes, setMes] = useState(`${hojeIso().slice(0, 7)}-01`);
  const consulta = useDespesas(academia.id, mes, ve);
  if (!ve) return <SemPermissao voltar={() => router.replace(voltar as Href)} />;
  return (
    <Pagina titulo="Despesas" voltarPara={voltar}>
      <EscolherMes mes={mes} aoMudar={setMes} />
      <Consulta consulta={consulta} linhas={4}>
        {(d) => <Conteudo dados={d} edita={edita} />}
      </Consulta>
    </Pagina>
  );
}
