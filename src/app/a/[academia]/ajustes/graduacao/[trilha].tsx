import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { useTrilhas, type NivelEditavel, type Trilha } from '@/dados/graduacao';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { CampoCor } from '@/telas/CampoCor';
import { Contador, maiuscula } from '@/telas/EscolherFaixa';
import { espaco } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { Faixa, type DesenhoFaixa } from '@/ui/Faixa';
import { Pagina, Secao } from '@/ui/Pagina';
import { Filtro } from '@/ui/Selecao';
import { Confirmacao } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

const MAXIMO = 10;
const nova: DesenhoFaixa = { nome: '', cor: '#f3f1ea', corPonteira: '#17181a', corGrau: '#f3f1ea', grausMaximo: 4 };
type Linha = { aulas: string; meses: string; idade: string };
const colunas: { campo: keyof Linha; titulo: string; maximo: number }[] = [
  { campo: 'aulas', titulo: 'Aulas', maximo: 5000 },
  { campo: 'meses', titulo: 'Meses', maximo: 240 },
  { campo: 'idade', titulo: 'Idade', maximo: 99 },
];

function Exigido({ titulo, linha, aoMudar }: { titulo: string; linha: Linha; aoMudar: (l: Linha) => void }) {
  return (
    <View style={{ gap: espaco.xs }}>
      <Texto variante="destaque">{titulo}</Texto>
      <View style={{ flexDirection: 'row', gap: espaco.xs }}>
        {colunas.map((c) => (
          <View key={c.campo} style={{ flex: 1, minWidth: 0 }}>
            <Campo rotulo={c.titulo} aria-label={`${titulo}: ${c.titulo.toLowerCase()}`} valor={linha[c.campo]} aoMudar={(v) => aoMudar({ ...linha, [c.campo]: v.replace(/\D/g, '').replace(/^0+/, '').slice(0, 4) })} inputMode="numeric" placeholder="–" erro={Number(linha[c.campo]) > c.maximo ? `Até ${c.maximo}` : undefined} />
          </View>
        ))}
      </View>
    </View>
  );
}

function Editor({ trilha: t, nivel: n, trilhas }: { trilha: Trilha; nivel: NivelEditavel | undefined; trilhas: Trilha[] }) {
  const router = useRouter();
  const { academia, peca } = useAcademia();
  const { executar, executando } = useAcao();
  const [f, setF] = useState<DesenhoFaixa>(n ?? (academia.esporte && academia.esporte !== 'jiu_jitsu' ? { ...nova, esporte: academia.esporte, corPonteira: nova.cor, grausMaximo: 0 } : nova));
  const [vira, setVira] = useState(n?.vira ?? []);
  const [exig, setExig] = useState<Linha[]>(
    Array.from({ length: MAXIMO + 1 }, (_, g) => {
      const e = n?.exigencias.find((x) => x.grau === g);
      return { aulas: `${e?.aulas ?? ''}`, meses: `${e?.meses ?? ''}`, idade: `${e?.idade ?? ''}` };
    }),
  );
  const [graus, setGraus] = useState(Math.min(1, f.grausMaximo));
  const [tentou, setTentou] = useState(false);
  const [retirar, setRetirar] = useState(false);
  const [erro, setErro] = useState<string>();
  const corda = f.esporte === 'muay_thai';
  const ativas = t.niveis.filter((x) => x.ativo);
  const posicao = n ? ativas.findIndex((x) => x.id === n.id) : ativas.length;
  const voltar = `/a/${academia.id}/ajustes/graduacao` as Href;
  const passos = Array.from({ length: f.grausMaximo + 1 }, (_, g) => g).filter((g) => g > 0 || posicao !== 0);
  const mudar = (x: Partial<DesenhoFaixa>) => setF({ ...f, ...x });
  const outras = trilhas.filter((x) => x.id !== t.id && x.niveis.some((y) => y.ativo));
  const acao = (a: string, sucesso: string) => executar(() => chamar('mudar_nivel', { p_nivel: n!.id, p_acao: a }), { sucesso, aoErro: setErro });
  const salvar = async () => {
    setTentou(true);
    if (f.nome.trim().length < 2 || passos.some((g) => colunas.some((c) => Number(exig[g][c.campo]) > c.maximo))) return;
    setErro(undefined);
    const valor = (v: string) => (v ? Number(v) : null);
    const p = { ...f, nome: f.nome.trim(), vira, exigencias: passos.map((g) => ({ grau: g, aulas: valor(exig[g].aulas), meses: valor(exig[g].meses), idade: valor(exig[g].idade) })) };
    if (await executar(() => chamar('salvar_nivel', { p_trilha: t.id, p_nivel: n?.id ?? null, p }), { sucesso: peca('Faixa salva.'), aoErro: setErro })) router.replace(voltar);
  };
  return (
    <>
      <View style={{ gap: espaco.xs }}>
        <Faixa desenho={{ ...f, nome: f.nome || 'nova' }} graus={Math.min(graus, f.grausMaximo)} altura={56} />
        {f.grausMaximo > 0 && <Contador rotulo="Graus no desenho" valor={Math.min(graus, f.grausMaximo)} maximo={f.grausMaximo} aoMudar={setGraus} />}
      </View>
      <Cartao>
        <Campo rotulo={peca('Nome da faixa')} valor={f.nome} aoMudar={(nome) => mudar({ nome })} maxLength={40} placeholder="azul" autoCapitalize="none" erro={tentou && f.nome.trim().length < 2 ? peca('Dê um nome à faixa.') : undefined} />
        <CampoCor rotulo={corda ? 'Corda' : 'Tecido'} cor={f.cor} aoMudar={(c) => c && mudar({ cor: c })} />
        {!corda && <CampoCor rotulo="Listra no centro" cor={f.corCentral} opcional aoMudar={(corCentral) => mudar({ corCentral })} />}
        <CampoCor rotulo={corda ? 'Segunda cor da trança' : 'Blocos alternados'} cor={f.corAlternada} opcional aoMudar={(corAlternada) => mudar({ corAlternada })} />
        <CampoCor rotulo={f.esporte ? 'Ponta' : 'Ponteira'} cor={f.corPonteira} aoMudar={(c) => c && mudar({ corPonteira: c })} />
        <CampoCor rotulo={corda ? 'Segunda cor da ponta' : 'Borda da ponteira'} cor={f.corBordaPonteira} opcional aoMudar={(corBordaPonteira) => mudar({ corBordaPonteira })} />
        {!corda && <CampoCor rotulo="Graus" cor={f.corGrau} aoMudar={(c) => c && mudar({ corGrau: c })} />}
        {!corda && <Contador rotulo="Quantidade de graus" valor={f.grausMaximo} maximo={MAXIMO} aoMudar={(grausMaximo) => mudar({ grausMaximo })} />}
      </Cartao>
      <Secao titulo="O que cada passo exige" texto={peca(`Deixe vazio o que não é exigido. Para receber a faixa, aulas e meses contam desde a faixa anterior.${f.grausMaximo > 0 ? ' Para cada grau, desde a última graduação.' : ''}`)}>
        <Cartao>
          {passos.length === 0 && <Texto cor="textoSuave">{peca(f.grausMaximo === 0 && f.esporte ? 'A primeira faixa não exige nada.' : 'A primeira faixa sem graus não exige nada.')}</Texto>}
          {passos.map((g) => (
            <Exigido key={g} titulo={g === 0 ? peca('Receber a faixa') : `${g}º grau`} linha={exig[g]} aoMudar={(l) => setExig(exig.map((x, i) => (i === g ? l : x)))} />
          ))}
        </Cartao>
      </Secao>
      {t.idade_max !== null && outras.length > 0 && (
        <Secao titulo="Ao passar da idade" texto={peca(`Quem passa dos ${t.idade_max} anos com esta faixa pode ir para:`)}>
          {outras.map((o) => (
            <View key={o.id} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
              {o.niveis
                .filter((x) => x.ativo)
                .map((x) => (
                  <Filtro key={x.id} titulo={maiuscula(x.nome)} rotulo={`${o.nome}: ${x.nome}`} ativo={vira.includes(x.id)} aoMudar={(v) => setVira(v ? [...vira, x.id] : vira.filter((y) => y !== x.id))} />
                ))}
            </View>
          ))}
        </Secao>
      )}
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <Botao titulo={peca('Salvar faixa')} largo carregando={executando} aoTocar={() => void salvar()} />
      {n && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
          {n.ativo && posicao > 0 && <Botao titulo="Mover para antes" variante="secundario" desativado={executando} aoTocar={() => void acao('subir', 'Ordem atualizada.')} />}
          {n.ativo && posicao < ativas.length - 1 && <Botao titulo="Mover para depois" variante="secundario" desativado={executando} aoTocar={() => void acao('descer', 'Ordem atualizada.')} />}
          {n.ativo ? <Botao titulo={peca('Retirar faixa')} variante="perigo" aoTocar={() => setRetirar(true)} /> : <Botao titulo="Usar de novo" variante="secundario" aoTocar={() => void acao('reativar', peca('A faixa voltou à trilha.'))} />}
        </View>
      )}
      <Confirmacao
        aberta={retirar}
        titulo={peca(`Retirar a faixa ${f.nome}?`)}
        texto={peca('Se algum aluno já recebeu esta faixa, ela continua no histórico e só deixa de aparecer para novas graduações.')}
        acao={peca('Retirar faixa')}
        aoFechar={() => setRetirar(false)}
        aoConfirmar={() => {
          setRetirar(false);
          void acao('apagar', peca('Faixa retirada da trilha.')).then((ok) => ok && router.replace(voltar));
        }}
      />
    </>
  );
}

export default function EditarFaixa() {
  const router = useRouter();
  const { academia, peca, pode } = useAcademia();
  const { trilha: id, faixa } = useLocalSearchParams<{ trilha: string; faixa?: string }>();
  const trilhas = useTrilhas(academia.id);
  const voltar = `/a/${academia.id}/ajustes/graduacao`;
  if (!pode('graduacao.configurar')) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}/ajustes` as Href)} />;
  return (
    <Pagina estreita titulo={peca(faixa ? 'Editar faixa' : 'Nova faixa')} texto={trilhas.data?.find((t) => t.id === id)?.nome} voltarPara={voltar}>
      <Consulta consulta={trilhas}>
        {(lista) => {
          const t = lista.find((x) => x.id === id);
          const n = t?.niveis.find((x) => x.id === faixa);
          return t && (n || !faixa) ? <Editor key={faixa ?? 'nova'} trilha={t} nivel={n} trilhas={lista} /> : <Texto>{peca('Esta faixa não existe mais.')}</Texto>;
        }}
      </Consulta>
    </Pagina>
  );
}
