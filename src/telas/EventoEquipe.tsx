import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { mostrarResultados, nomeColocacao, pago, quadroDeMedalhas, situacaoInscricao, useCandidatos, type Candidato, type Colocacao, type EventoCompleto, type Inscricao, type Resultado } from '@/dados/eventos';
import { mensagemDoErro } from '@/dados/erros';
import { reais } from '@/dados/financeiro';
import { contar } from '@/dados/loja';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { hojeIso } from '@/dados/validar';
import { espaco } from '@/tema/tokens';
import { Cartao, Item } from '@/ui/Basicos';
import { Botao, BotaoIcone } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Ellipsis, Pencil, UserPlus } from '@/ui/icones';
import { Secao } from '@/ui/Pagina';
import { Filtro } from '@/ui/Selecao';
import { Confirmacao, Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';
import { useEspera } from '@/ui/useEspera';

const primeiro = (nome: string) => nome.split(' ')[0];
const Erro = ({ texto }: { texto?: string }) =>
  texto ? (
    <Texto cor="perigo" role="alert">
      {texto}
    </Texto>
  ) : null;

function Inscrever({ e, aoFechar }: { e: EventoCompleto; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const [busca, setBusca] = useState('');
  const [quem, setQuem] = useState<Candidato>();
  const [pagador, setPagador] = useState<string>();
  const [erro, setErro] = useState<string>();
  const lista = useCandidatos(e.id, useEspera(busca.trim()));
  if (!quem)
    return (
      <>
        <Campo tipo="busca" rotulo="Nome ou matrícula" valor={busca} aoMudar={setBusca} autoFocus />
        {lista.error && <Erro texto={mensagemDoErro(lista.error)} />}
        {lista.data?.length === 0 && <Texto cor="textoSuave">{busca ? 'Ninguém com esse nome para inscrever.' : 'Todos os alunos já estão inscritos.'}</Texto>}
        {lista.data && lista.data.length > 0 && (
          <Cartao semPreenchimento>
            {lista.data.map((a, i) => (
              <Item
                key={a.id}
                titulo={a.nome}
                detalhe={`Matrícula ${a.matricula}${a.na_idade ? '' : '. Fora da idade do evento'}`}
                aoTocar={() => {
                  setQuem(a);
                  setPagador(a.pagadores[0]?.id);
                }}
                ultimo={i === lista.data.length - 1}
              />
            ))}
          </Cartao>
        )}
      </>
    );
  const pode = e.preco === 0 || pagador;
  return (
    <>
      <View>
        <Texto variante="destaque">{quem.nome}</Texto>
        {!quem.na_idade && <Texto cor="alerta">Fora da idade deste evento. Você pode inscrever mesmo assim.</Texto>}
      </View>
      {e.preco > 0 && quem.pagadores.length > 0 && (
        <View style={{ gap: espaco.xs }}>
          <Texto variante="rotulo">Quem paga {reais(e.preco)}</Texto>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
            {quem.pagadores.map((p) => (
              <Filtro key={p.id} titulo={p.nome} ativo={p.id === pagador} aoMudar={() => setPagador(p.id)} />
            ))}
          </View>
        </View>
      )}
      {!pode && <Texto cor="alerta">Cadastre um responsável na ficha para poder cobrar.</Texto>}
      <Erro texto={erro} />
      <Botao titulo={`Inscrever ${primeiro(quem.nome)}`} largo carregando={executando} desativado={!pode} aoTocar={() => void executar(() => chamar('inscrever_pela_equipe', { p_evento: e.id, p_aluno: quem.id, p_pagador: pagador ?? null, p_preco: e.preco }), { sucesso: 'Inscrição feita.', aoErro: setErro }).then((ok) => ok && aoFechar())} />
      <Botao titulo="Escolher outra pessoa" variante="secundario" largo aoTocar={() => setQuem(undefined)} />
    </>
  );
}

function FormResultado({ i, r, aoFechar }: { i: Inscricao; r?: Resultado; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const [categoria, setCategoria] = useState(r?.categoria ?? '');
  const [colocacao, setColocacao] = useState<Colocacao | undefined>(r?.colocacao);
  const [erro, setErro] = useState<string>();
  const salvar = () => {
    if (categoria.trim().length < 2) return setErro('Informe a categoria.');
    if (!colocacao) return setErro('Escolha a colocação.');
    if (i.resultados.some((x) => x.id !== r?.id && x.categoria.toLowerCase() === categoria.trim().toLowerCase())) return setErro('Esta categoria já tem resultado.');
    void executar(() => chamar('salvar_resultado', { p_inscricao: i.id, p_resultado: r?.id ?? null, p_categoria: categoria, p_colocacao: colocacao }), { sucesso: 'Resultado salvo.', aoErro: setErro }).then((ok) => ok && aoFechar());
  };
  return (
    <>
      <Campo rotulo="Categoria" valor={categoria} aoMudar={setCategoria} maxLength={80} placeholder="Ex.: Adulto azul, médio" />
      <View role="group" aria-label="Colocação" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
        {(Object.keys(nomeColocacao) as Colocacao[]).map((c) => (
          <Filtro key={c} titulo={nomeColocacao[c]} ativo={c === colocacao} aoMudar={() => setColocacao(c)} />
        ))}
      </View>
      <Erro texto={erro} />
      <Botao titulo="Salvar resultado" largo carregando={executando} aoTocar={salvar} />
      {r && <Botao titulo="Apagar resultado" variante="discreto" largo aoTocar={() => void executar(() => chamar('apagar_resultado', { p_resultado: r.id }), { sucesso: 'Resultado apagado.', aoErro: setErro }).then((ok) => ok && aoFechar())} />}
    </>
  );
}

function Opcoes({ e, i, noDia, aoFechar }: { e: EventoCompleto; i: Inscricao; noDia: boolean; aoFechar: () => void }) {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const { executar, executando } = useAcao();
  const [resultado, setResultado] = useState<Resultado | 'novo'>();
  const [erro, setErro] = useState<string>();
  if (resultado) return <FormResultado i={i} r={resultado === 'novo' ? undefined : resultado} aoFechar={aoFechar} />;
  const preso = i.comprovante || (i.cobranca !== null && i.pagamento !== 'aberta');
  return (
    <>
      <Texto cor="textoSuave">{situacaoInscricao(i)}</Texto>
      {noDia && e.tipo === 'competicao' && (
        <>
          {i.resultados.map((r) => (
            <Botao key={r.id} titulo={`${nomeColocacao[r.colocacao]} em ${r.categoria}`} rotulo={`Editar ${nomeColocacao[r.colocacao]} em ${r.categoria}`} icone={Pencil} variante="secundario" largo aoTocar={() => setResultado(r)} />
          ))}
          <Botao titulo={i.resultados.length ? 'Outro resultado' : 'Registrar resultado'} largo aoTocar={() => setResultado('novo')} />
        </>
      )}
      {i.cobranca && pode('cobrancas.ver') && (
        <Botao
          titulo="Ver a cobrança"
          variante="secundario"
          largo
          aoTocar={() => {
            aoFechar();
            router.push(`/a/${academia.id}/financeiro/${i.cobranca}` as Href);
          }}
        />
      )}
      {i.resultados.length === 0 && (preso ? <Texto cor="textoSuave">{i.comprovante ? 'Para cancelar a inscrição, responda antes ao comprovante.' : 'Para cancelar a inscrição, devolva o pagamento na cobrança. Ela sai junto.'}</Texto> : <Botao titulo="Cancelar inscrição" variante="perigo" largo carregando={executando} aoTocar={() => void executar(() => chamar('cancelar_inscricao', { p_inscricao: i.id }), { sucesso: 'Inscrição cancelada.', aoErro: setErro }).then((ok) => ok && aoFechar())} />)}
      <Erro texto={erro} />
    </>
  );
}

function Cancelar({ e, aoFechar }: { e: EventoCompleto; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string>();
  const pagos = (e.lista ?? []).filter(pago).length;
  return (
    <>
      <Texto>
        Quem se inscreveu recebe um aviso com o motivo. Cobranças em aberto são canceladas.{pagos > 0 ? ` ${contar(pagos, 'pessoa já pagou', 'pessoas já pagaram')}: a devolução é feita por você, em cada cobrança.` : ''}
      </Texto>
      <Campo rotulo="Motivo" valor={motivo} aoMudar={setMotivo} maxLength={300} placeholder="Ex.: O convidado não poderá vir" />
      <Erro texto={erro} />
      <Botao titulo="Cancelar evento" variante="perigo" largo carregando={executando} aoTocar={() => (motivo.trim().length < 5 ? setErro('Escreva o motivo. Quem se inscreveu vai ler.') : void executar(() => chamar('cancelar_evento', { p_evento: e.id, p_motivo: motivo }), { sucesso: 'Evento cancelado.', aoErro: setErro }).then((ok) => ok && aoFechar()))} />
    </>
  );
}

/** Cada linha grava por si: dá para marcar várias pessoas seguidas, sem esperar. */
function Veio({ i }: { i: Inscricao }) {
  const { executar } = useAcao();
  const [agora, setAgora] = useState<boolean | null>(null);
  const veio = agora ?? i.presente === true;
  const mudar = async (sim: boolean) => {
    setAgora(sim);
    await executar(() => chamar('marcar_no_evento', { p_inscricao: i.id, p_presente: sim ? true : null }));
    setAgora(null);
  };
  return <Filtro titulo="Veio" rotulo={`${i.nome} veio`} ativo={veio} aoMudar={(sim) => void mudar(sim)} />;
}

/** O que só quem cuida de eventos vê: ações, inscritos, presença e resultados. */
export function EventoEquipe({ e, lista }: { e: EventoCompleto; lista: Inscricao[] }) {
  const router = useRouter();
  const { academia } = useAcademia();
  const { executar } = useAcao();
  const [folha, setFolha] = useState<'inscrever' | 'cancelar' | string>('');
  const [visivel, setVisivel] = useState(false);
  const [apagar, setApagar] = useState(false);
  const base = `/a/${academia.id}/eventos`;
  const noDia = !e.cancelado && e.comeca.slice(0, 10) <= hojeIso();
  const abrir = (f: string) => {
    setFolha(f);
    setVisivel(true);
  };
  const fechar = () => setVisivel(false);
  const aberto = lista.find((i) => i.id === folha);
  const pendentes = lista.filter((i) => i.pagamento === 'aberta').length;
  const vieram = lista.filter((i) => i.presente).length;
  const medalhas = quadroDeMedalhas(lista);
  const resumo = [
    lista.length === 0 ? null : contar(lista.length, 'pessoa', 'pessoas'),
    pendentes > 0 ? `${pendentes} a pagar` : null,
    noDia && vieram > 0 ? contar(vieram, 'presente', 'presentes') : null,
    medalhas || null,
  ].filter(Boolean);
  const cheio = e.vagas !== null && e.inscritos >= e.vagas;
  return (
    <>
      {!e.cancelado && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
          {e.publicado && !cheio && <Botao titulo="Inscrever aluno" icone={UserPlus} aoTocar={() => abrir('inscrever')} />}
          <Botao titulo="Editar" icone={Pencil} variante="secundario" aoTocar={() => router.push(`${base}/editar?id=${e.id}` as Href)} />
          {!e.publicado ? <Botao titulo="Apagar" variante="discreto" aoTocar={() => setApagar(true)} /> : !e.comecou && <Botao titulo="Cancelar evento" variante="discreto" aoTocar={() => abrir('cancelar')} />}
        </View>
      )}
      {e.publicado && (
        <Secao titulo={e.cancelado ? 'Falta resolver' : 'Inscritos'} texto={resumo.join(', ') || undefined}>
          {lista.length === 0 ? (
            <Texto cor="textoSuave">{e.cancelado ? 'Nada pendente: ninguém ficou inscrito.' : 'Ninguém se inscreveu ainda.'}</Texto>
          ) : (
            <Cartao semPreenchimento>
              {lista.map((i, n) => (
                <Item
                  key={i.id}
                  titulo={i.nome}
                  detalhe={[e.cancelado && pago(i) ? 'Pago: falta devolver' : situacaoInscricao(i), i.resultados.length ? mostrarResultados(i.resultados) : null].filter(Boolean).join('. ')}
                  fim={
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.xxs }}>
                      {noDia && i.resultados.length === 0 && <Veio i={i} />}
                      <BotaoIcone icone={Ellipsis} rotulo={`Opções de ${i.nome}`} aoTocar={() => abrir(i.id)} />
                    </View>
                  }
                  ultimo={n === lista.length - 1}
                />
              ))}
            </Cartao>
          )}
        </Secao>
      )}
      <Folha aberta={visivel} titulo={folha === 'inscrever' ? 'Inscrever aluno' : folha === 'cancelar' ? 'Cancelar este evento?' : (aberto?.nome ?? 'Inscrição')} aoFechar={fechar}>
        {visivel && folha === 'inscrever' && <Inscrever e={e} aoFechar={fechar} />}
        {visivel && folha === 'cancelar' && <Cancelar e={e} aoFechar={fechar} />}
        {visivel && aberto && <Opcoes e={e} i={aberto} noDia={noDia} aoFechar={fechar} />}
      </Folha>
      <Confirmacao
        aberta={apagar}
        titulo="Apagar este rascunho?"
        texto="Ninguém se inscreveu. Não dá para desfazer."
        acao="Apagar evento"
        aoFechar={() => setApagar(false)}
        aoConfirmar={() => {
          setApagar(false);
          void executar(() => chamar('apagar_evento', { p_evento: e.id }), { sucesso: 'Evento apagado.', esquecer: ['evento'] }).then((ok) => ok && router.replace(base as Href));
        }}
      />
    </>
  );
}
