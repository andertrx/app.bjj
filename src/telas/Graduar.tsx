import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { dentroDoExigido, nomeDoPasso, oQueFalta, registrarGraduacoes, useTrilhas, type SituacaoGraduacao, type Trilha } from '@/dados/graduacao';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { hojeIso, lerData, mascaraData, mostrarData } from '@/dados/validar';
import { useTema } from '@/tema/Tema';
import { Cartao, Item } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { Award } from '@/ui/icones';
import { Texto } from '@/ui/Texto';
import { Amostra, EscolherFaixa, maiuscula, type Escolha } from './EscolherFaixa';

export type PessoaGraduar = { id: string; nome: string } & SituacaoGraduacao;
type Feita = { aluno: string; codigo: string };

const erroData = (v: string) => {
  const d = lerData(v);
  return d && d <= hojeIso() ? undefined : 'Informe uma data até hoje, no formato dia/mês/ano.';
};

function Certificados({ feitas, pessoas, aoFechar }: { feitas: Feita[]; pessoas: PessoaGraduar[]; aoFechar: () => void }) {
  const router = useRouter();
  const { cores } = useTema();
  return (
    <>
      <Texto>{feitas.length === 1 ? 'Graduação registrada. O certificado já pode ser aberto, impresso ou enviado.' : `${feitas.length} graduações registradas. Os certificados já podem ser abertos.`}</Texto>
      <Cartao semPreenchimento>
        {feitas.map((f, i) => (
          <Item key={f.codigo} titulo={pessoas.find((p) => p.id === f.aluno)?.nome ?? 'Aluno'} detalhe="Abrir certificado" inicio={<Award size={24} color={cores.destaqueTexto} />} aoTocar={() => router.push(`/c/${f.codigo}` as Href)} ultimo={i === feitas.length - 1} />
        ))}
      </Cartao>
      <Botao titulo="Concluir" largo aoTocar={aoFechar} />
    </>
  );
}

/** Um aluno: o próximo passo já vem escolhido. Qualquer outro exige justificativa. */
function Individual({ pessoa: p, trilhas, aoRegistrar }: { pessoa: PessoaGraduar & { informada: true }; trilhas: Trilha[]; aoRegistrar: (f: Feita[]) => void }) {
  const { academia, peca } = useAcademia();
  const { executar, executando } = useAcao();
  const px = p.proximo;
  const [outra, setOutra] = useState(!px || (px.tipo === 'trilha' && px.opcoes.length === 0));
  const [escolha, setEscolha] = useState<Escolha>(
    px && px.tipo !== 'trilha' ? { trilha: p.trilha, nivel: px.faixa.id, grau: px.grau } : { trilha: px?.tipo === 'trilha' ? (trilhas.find((t) => t.niveis.some((n) => n.id === px.opcoes[0]?.id))?.id ?? p.trilha) : p.trilha, nivel: null, grau: 0 },
  );
  const [data, setData] = useState(mostrarData(hojeIso()));
  const [nota, setNota] = useState('');
  const [motivo, setMotivo] = useState('');
  const [tentou, setTentou] = useState(false);
  const [erro, setErro] = useState<string>();
  const dentro = escolha.nivel !== null && dentroDoExigido(px, escolha.nivel, escolha.grau);
  const falta = px ? oQueFalta(px, hojeIso()) : [];
  const salvar = async () => {
    setTentou(true);
    if (!escolha.nivel || erroData(data) || (!dentro && motivo.trim().length < 5)) return;
    setErro(undefined);
    const nivel = escolha.nivel;
    let feitas: Feita[] = [];
    if (await executar(async () => void (feitas = await registrarGraduacoes(academia.id, [{ aluno: p.id, nivel, grau: escolha.grau, justificativa: motivo }], lerData(data)!, nota)), { aoErro: setErro })) aoRegistrar(feitas);
  };
  return (
    <>
      {outra ? (
        <EscolherFaixa trilhas={trilhas} escolha={escolha} aoMudar={setEscolha} />
      ) : px?.tipo === 'trilha' ? (
        <>
          <Texto>Pela idade, {p.nome.split(' ')[0]} passa para outra trilha. {peca('Escolha a faixa.')}</Texto>
          <View role="radiogroup" aria-label={peca('Faixa')}>
            <Cartao semPreenchimento>
              {px.opcoes.map((n, i) => (
                <Item key={n.id} titulo={maiuscula(n.nome)} inicio={<Amostra faixa={n} />} marcado={n.id === escolha.nivel} aoTocar={() => setEscolha({ ...escolha, nivel: n.id, grau: 0 })} ultimo={i === px.opcoes.length - 1} />
              ))}
            </Cartao>
          </View>
        </>
      ) : (
        px && (
          <Cartao semPreenchimento>
            <Item titulo={maiuscula(nomeDoPasso(px))} detalhe={px.apto ? 'Cumpre as exigências' : px.livre ? 'Sem exigência cadastrada' : falta.join('. ')} inicio={<Amostra faixa={px.faixa} />} ultimo />
          </Cartao>
        )
      )}
      {!outra && <Botao titulo={peca(trilhas.some((t) => t.niveis.some((n) => n.grausMaximo > 0)) ? 'Escolher outra faixa ou grau' : 'Escolher outra faixa')} variante="discreto" aoTocar={() => setOutra(true)} />}
      {tentou && !escolha.nivel && (
        <Texto cor="perigo" role="alert">
          {peca('Escolha a faixa.')}
        </Texto>
      )}
      {escolha.nivel && !dentro && (
        <Campo rotulo="Justificativa" valor={motivo} aoMudar={setMotivo} maxLength={500} multiline ajuda="Este passo está fora das exigências da academia. A justificativa fica guardada, só para a equipe." erro={tentou && motivo.trim().length < 5 ? 'Escreva por que está graduando agora.' : undefined} />
      )}
      <Campo rotulo="Data" valor={data} aoMudar={(v) => setData(mascaraData(v))} inputMode="numeric" erro={tentou ? erroData(data) : undefined} />
      <Campo rotulo="Observação (opcional)" valor={nota} aoMudar={setNota} maxLength={500} ajuda="O aluno e os responsáveis veem." />
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <Botao titulo="Registrar graduação" largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}

/** Vários de uma vez: cada um recebe o próprio próximo passo. */
function Lote({ pessoas, aoRegistrar }: { pessoas: PessoaGraduar[]; aoRegistrar: (f: Feita[]) => void }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [data, setData] = useState(mostrarData(hojeIso()));
  const [nota, setNota] = useState('');
  const [erro, setErro] = useState<string>();
  const itens = pessoas.flatMap((p) => (p.informada && p.proximo && p.proximo.tipo !== 'trilha' ? [{ p, px: p.proximo }] : []));
  const salvar = async () => {
    setErro(erroData(data));
    if (erroData(data)) return;
    let feitas: Feita[] = [];
    if (await executar(async () => void (feitas = await registrarGraduacoes(academia.id, itens.map(({ p, px }) => ({ aluno: p.id, nivel: px.faixa.id, grau: px.grau })), lerData(data)!, nota)), { aoErro: setErro })) aoRegistrar(feitas);
  };
  return (
    <>
      <Cartao semPreenchimento>
        {itens.map(({ p, px }, i) => (
          <Item key={p.id} titulo={p.nome} detalhe={`Recebe ${px.tipo === 'faixa' ? 'a' : 'o'} ${nomeDoPasso(px)}`} inicio={<Amostra faixa={px.faixa} />} ultimo={i === itens.length - 1} />
        ))}
      </Cartao>
      <Campo rotulo="Data" valor={data} aoMudar={(v) => setData(mascaraData(v))} inputMode="numeric" />
      <Campo rotulo="Observação para todos (opcional)" valor={nota} aoMudar={setNota} maxLength={500} />
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <Botao titulo={`Registrar ${itens.length} graduações`} largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}

export function Graduar({ pessoas, aoFechar }: { pessoas: PessoaGraduar[]; aoFechar: () => void }) {
  const { academia } = useAcademia();
  const trilhas = useTrilhas(academia.id);
  // Guarda quem estava na folha: a lista por trás muda assim que a graduação é gravada.
  const [quem] = useState(pessoas);
  const [feitas, setFeitas] = useState<Feita[] | null>(null);
  if (feitas) return <Certificados feitas={feitas} pessoas={quem} aoFechar={aoFechar} />;
  const um = quem[0];
  if (quem.length > 1) return <Lote pessoas={quem} aoRegistrar={setFeitas} />;
  return <Consulta consulta={trilhas}>{(t) => (um.informada ? <Individual pessoa={um} trilhas={t} aoRegistrar={setFeitas} /> : null)}</Consulta>;
}

/** A faixa com que a pessoa chegou ao sistema. Vale para um aluno ou para vários com a mesma faixa. */
export function InformarFaixa({ pessoas, aoFechar }: { pessoas: PessoaGraduar[]; aoFechar: () => void }) {
  const { academia, peca } = useAcademia();
  const consulta = useTrilhas(academia.id);
  const { executar, executando } = useAcao();
  const [escolha, setEscolha] = useState<Escolha>({ trilha: pessoas[0].trilha ?? '', nivel: null, grau: 0 });
  const [d, setD] = useState({ grau: '', faixa: '', aulas: '', aulasFaixa: '' });
  const [tentou, setTentou] = useState(false);
  const [erro, setErro] = useState<string>();
  const ruim = (v: string) => (v ? erroData(v) : undefined);
  const numero = (v: string) => v.replace(/\D/g, '').slice(0, 4);
  const salvar = async () => {
    setTentou(true);
    if (!escolha.nivel || ruim(d.grau) || ruim(d.faixa)) return;
    setErro(undefined);
    const desde = lerData(d.faixa);
    const itens = pessoas.map((p) => ({ aluno: p.id, nivel: escolha.nivel, grau: escolha.grau, data: lerData(d.grau) ?? (escolha.grau === 0 ? desde : null), faixa_desde: desde, aulas_grau: Number(d.aulas || 0), aulas_faixa: Number(d.aulasFaixa || 0) }));
    if (await executar(() => chamar('informar_faixas', { p_academia: academia.id, p_itens: itens }), { sucesso: pessoas.length === 1 ? peca('Faixa informada.') : peca(`Faixa informada para ${pessoas.length} alunos.`), aoErro: setErro })) aoFechar();
  };
  return (
    <Consulta consulta={consulta}>
      {(trilhas) => (
        <>
          <Texto cor="textoSuave">{pessoas.length === 1 ? `${peca('A faixa')} que ${pessoas[0].nome.split(' ')[0]} usa hoje.` : `${peca('A mesma faixa')} para ${pessoas.length} alunos: ${pessoas.map((p) => p.nome.split(' ')[0]).join(', ')}.`} Não gera certificado.</Texto>
          <EscolherFaixa trilhas={trilhas} escolha={escolha} aoMudar={setEscolha} />
          {escolha.nivel && (
            <>
              <Campo rotulo={peca('Na faixa desde (opcional)')} valor={d.faixa} aoMudar={(v) => setD({ ...d, faixa: mascaraData(v) })} inputMode="numeric" placeholder="dd/mm/aaaa" erro={tentou ? ruim(d.faixa) : undefined} ajuda="Sem a data, vale o início na academia." />
              {escolha.grau > 0 && <Campo rotulo="Último grau em (opcional)" valor={d.grau} aoMudar={(v) => setD({ ...d, grau: mascaraData(v) })} inputMode="numeric" placeholder="dd/mm/aaaa" erro={tentou ? ruim(d.grau) : undefined} />}
              <Campo rotulo={escolha.grau > 0 ? 'Aulas desde o último grau' : peca('Aulas desde que recebeu a faixa')} valor={d.aulas} aoMudar={(v) => setD({ ...d, aulas: numero(v) })} inputMode="numeric" ajuda="Só as de antes do sistema. As presenças confirmadas aqui somam sozinhas." />
              {escolha.grau > 0 && <Campo rotulo={peca('Aulas desde que recebeu a faixa')} valor={d.aulasFaixa} aoMudar={(v) => setD({ ...d, aulasFaixa: numero(v) })} inputMode="numeric" />}
            </>
          )}
          {(erro || (tentou && !escolha.nivel)) && (
            <Texto cor="perigo" role="alert">
              {erro ?? peca('Escolha a faixa.')}
            </Texto>
          )}
          <Botao titulo={peca('Salvar faixa')} largo carregando={executando} aoTocar={() => void salvar()} />
        </>
      )}
    </Consulta>
  );
}
