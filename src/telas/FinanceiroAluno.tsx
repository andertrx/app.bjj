import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import type { Aluno } from '@/dados/alunos';
import { descreverDesconto, lerDinheiro, mascaraDinheiro, nomePeriodo, proximoDia, reais, useFinanceiroAluno, usePlanos, type FinanceiroAluno as Dados } from '@/dados/financeiro';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { hojeIso, lerData, mascaraData, mostrarData } from '@/dados/validar';
import { espaco } from '@/tema/tokens';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { Secao } from '@/ui/Pagina';
import { Filtro } from '@/ui/Selecao';
import { Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';
import { Linha } from './Linha';
import { LinhaCobranca } from './LinhaCobranca';

const Erro = ({ texto }: { texto?: string }) =>
  texto ? (
    <Texto cor="perigo" role="alert">
      {texto}
    </Texto>
  ) : null;

function Pagador({ d, valor, aoMudar }: { d: Dados; valor: string | undefined; aoMudar: (id: string) => void }) {
  if (d.pagadores.length === 0) return <Texto cor="perigo">Inclua antes um responsável: menor de idade não pode ser quem paga.</Texto>;
  return (
    <View style={{ gap: espaco.xs }}>
      <Texto variante="rotulo">Quem paga</Texto>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
        {d.pagadores.map((p) => (
          <Filtro key={p.id} titulo={p.nome} ativo={valor === p.id} aoMudar={() => aoMudar(p.id)} />
        ))}
      </View>
    </View>
  );
}

function AplicarPlano({ aluno, d, aoFechar }: { aluno: string; d: Dados; aoFechar: () => void }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const c = d.contrato;
  const consulta = usePlanos(academia.id);
  const [plano, setPlano] = useState(c?.plano);
  const [pagador, setPagador] = useState(c?.pagador ?? d.pagadores[0]?.id);
  const [valor, setValor] = useState(c ? mascaraDinheiro(`${c.valor}`) : '');
  const [data, setData] = useState(mostrarData(c?.proximo ?? proximoDia(10, hojeIso())));
  const [descontos, setDescontos] = useState(c?.descontos ?? []);
  const [erro, setErro] = useState<string>();
  const salvar = async () => {
    const proximo = lerData(data);
    const v = lerDinheiro(valor);
    if (!plano) return setErro('Escolha o plano.');
    if (!pagador) return setErro('Escolha quem paga.');
    if (v < 100) return setErro('Informe um valor a partir de R$ 1,00.');
    if (!proximo) return setErro('Vencimento: use o formato dia/mês/ano.');
    setErro(undefined);
    if (await executar(() => chamar('salvar_contrato', { p_aluno: aluno, p: { plano, pagador, valor: v, proximo, descontos } }), { sucesso: c ? 'Plano atualizado.' : 'Plano aplicado.', aoErro: setErro })) aoFechar();
  };
  return (
    <Consulta consulta={consulta} linhas={3}>
      {({ planos, descontos: todos }) => {
        const opcoes = planos.filter((p) => p.ativo || p.id === c?.plano);
        const manuais = todos.filter((x) => x.regra === 'manual' && (x.ativo || descontos.some((y) => y.id === x.id)));
        const escolhido = planos.find((p) => p.id === plano);
        if (opcoes.length === 0) return <Texto>Ainda não há planos. Crie o primeiro em Financeiro, Planos.</Texto>;
        return (
          <>
            <View style={{ gap: espaco.xs }}>
              <Texto variante="rotulo">Plano</Texto>
              <View role="radiogroup" aria-label="Plano">
                <Cartao semPreenchimento>
                  {opcoes.map((p, i) => (
                    <Item
                      key={p.id}
                      titulo={p.nome}
                      detalhe={`${reais(p.valor)} ${nomePeriodo[p.meses]}`}
                      marcado={p.id === plano}
                      aoTocar={() => {
                        setPlano(p.id);
                        setValor(mascaraDinheiro(`${p.valor}`));
                      }}
                      ultimo={i === opcoes.length - 1}
                    />
                  ))}
                </Cartao>
              </View>
            </View>
            <Pagador d={d} valor={pagador} aoMudar={setPagador} />
            <Campo rotulo="Valor combinado (R$)" valor={valor} aoMudar={(v) => setValor(mascaraDinheiro(v))} inputMode="numeric" ajuda={escolhido && lerDinheiro(valor) !== escolhido.valor ? `O valor do plano é ${reais(escolhido.valor)}.` : undefined} />
            <Campo rotulo={c ? 'Próximo vencimento' : 'Primeiro vencimento'} valor={data} aoMudar={(v) => setData(mascaraData(v))} inputMode="numeric" placeholder="dd/mm/aaaa" ajuda="O dia se repete nas próximas. Use um dia de 1 a 28." />
            {manuais.length > 0 && (
              <View style={{ gap: espaco.xs }}>
                <Texto variante="rotulo">Descontos</Texto>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
                  {manuais.map((x) => (
                    <Filtro key={x.id} titulo={`${x.nome}, ${descreverDesconto(x)}`} ativo={descontos.some((y) => y.id === x.id)} aoMudar={(liga) => setDescontos(liga ? [...descontos, { id: x.id, ate: null }] : descontos.filter((y) => y.id !== x.id))} />
                  ))}
                </View>
              </View>
            )}
            {c && <Texto cor="textoSuave">Cobranças que já foram geradas não mudam.</Texto>}
            <Erro texto={erro} />
            <Botao titulo={c ? 'Salvar plano' : 'Aplicar plano'} largo carregando={executando} aoTocar={() => void salvar()} />
          </>
        );
      }}
    </Consulta>
  );
}

function NovaCobranca({ aluno, d, aoFechar }: { aluno: string; d: Dados; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const [descricao, setDescricao] = useState('');
  const [valor, setValor] = useState('');
  const [data, setData] = useState(mostrarData(hojeIso()));
  const [pagador, setPagador] = useState(d.contrato?.pagador ?? d.pagadores[0]?.id);
  const [erro, setErro] = useState<string>();
  const salvar = async () => {
    const em = lerData(data);
    if (descricao.trim().length < 2) return setErro('Escreva o que está sendo cobrado.');
    if (lerDinheiro(valor) < 100) return setErro('Informe um valor a partir de R$ 1,00.');
    if (!em) return setErro('Vencimento: use o formato dia/mês/ano.');
    setErro(undefined);
    if (await executar(() => chamar('criar_cobranca', { p_aluno: aluno, p_pagador: pagador, p_vencimento: em, p_descricao: descricao, p_valor: lerDinheiro(valor) }), { sucesso: 'Cobrança criada.', aoErro: setErro })) aoFechar();
  };
  return (
    <>
      <Campo rotulo="O que é" valor={descricao} aoMudar={setDescricao} maxLength={120} placeholder="Ex.: Kimono, exame de faixa" />
      <Campo rotulo="Valor (R$)" valor={valor} aoMudar={(v) => setValor(mascaraDinheiro(v))} inputMode="numeric" placeholder="0,00" />
      <Campo rotulo="Vencimento" valor={data} aoMudar={(v) => setData(mascaraData(v))} inputMode="numeric" placeholder="dd/mm/aaaa" />
      <Pagador d={d} valor={pagador} aoMudar={setPagador} />
      <Erro texto={erro} />
      <Botao titulo="Criar cobrança" largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}

function Encerrar({ aluno, aoFechar }: { aluno: string; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const [motivo, setMotivo] = useState('');
  return (
    <>
      <Texto>As próximas mensalidades deixam de ser geradas. O que já foi cobrado continua valendo.</Texto>
      <Campo rotulo="Motivo (opcional)" valor={motivo} aoMudar={setMotivo} maxLength={300} />
      <Botao titulo="Encerrar plano" variante="perigo" largo carregando={executando} aoTocar={() => void executar(() => chamar('encerrar_contrato', { p_aluno: aluno, p_motivo: motivo }), { sucesso: 'Plano encerrado.' }).then((ok) => ok && aoFechar())} />
    </>
  );
}

/** Plano e cobranças na ficha, só para quem pode ver cobranças. */
export function FinanceiroAluno({ aluno }: { aluno: Aluno }) {
  const { academia, pode } = useAcademia();
  const consulta = useFinanceiroAluno(aluno.id, pode('cobrancas.ver'));
  const [folha, setFolha] = useState<'plano' | 'cobranca' | 'encerrar' | null>(null);
  const [todas, setTodas] = useState(false);
  const fechar = () => setFolha(null);
  if (!pode('cobrancas.ver')) return null;
  const aplica = pode('financeiro.contratos') && aluno.situacao !== 'inativo';
  return (
    <Secao titulo="Plano e cobranças">
      <Consulta consulta={consulta} linhas={2}>
        {(d) => {
          const c = d.contrato;
          const lista = todas ? d.cobrancas : d.cobrancas.slice(0, 4);
          return (
            <>
              <Cartao>
                {d.bloqueado && (
                  <View style={{ flexDirection: 'row' }}>
                    <Selo titulo="Check-in bloqueado por atraso" tom="perigo" />
                  </View>
                )}
                {c ? (
                  <>
                    <Linha rotulo="Plano" valor={c.plano_nome} />
                    <Linha rotulo="Valor" valor={`${reais(c.valor - c.desconto)} ${nomePeriodo[c.meses]}${c.desconto > 0 ? `, com ${reais(c.desconto)} de desconto` : ''}`} />
                    <Linha rotulo="Próxima mensalidade a gerar" valor={aluno.situacao === 'trancado' ? 'Parada enquanto a matrícula estiver trancada' : `Vence em ${mostrarData(c.proximo)}`} />
                    <Linha rotulo="Quem paga" valor={c.pagador_nome} />
                  </>
                ) : (
                  <Texto cor="textoSuave">Sem plano. A mensalidade não é gerada.</Texto>
                )}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
                  {aplica && <Botao titulo={c ? 'Mudar plano' : 'Aplicar plano'} variante={c ? 'secundario' : 'primario'} aoTocar={() => setFolha('plano')} />}
                  {aplica && c && <Botao titulo="Encerrar plano" variante="discreto" aoTocar={() => setFolha('encerrar')} />}
                  <Botao titulo="Cobrança avulsa" variante="secundario" aoTocar={() => setFolha('cobranca')} />
                </View>
              </Cartao>
              {d.cobrancas.length > 0 && (
                <Cartao semPreenchimento>
                  {lista.map((x, i) => (
                    <LinhaCobranca key={x.id} c={x} base={`/a/${academia.id}/financeiro`} quem={false} ultimo={i === lista.length - 1} />
                  ))}
                </Cartao>
              )}
              {!todas && d.cobrancas.length > 4 && <Botao titulo="Ver as últimas 24" variante="discreto" aoTocar={() => setTodas(true)} />}
              <Folha aberta={folha !== null} titulo={folha === 'plano' ? (c ? 'Mudar plano' : 'Aplicar plano') : folha === 'encerrar' ? 'Encerrar plano?' : 'Cobrança avulsa'} aoFechar={fechar}>
                {folha === 'plano' && <AplicarPlano aluno={aluno.id} d={d} aoFechar={fechar} />}
                {folha === 'cobranca' && <NovaCobranca aluno={aluno.id} d={d} aoFechar={fechar} />}
                {folha === 'encerrar' && <Encerrar aluno={aluno.id} aoFechar={fechar} />}
              </Folha>
            </>
          );
        }}
      </Consulta>
    </Secao>
  );
}
