import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { comPeca, nomeEsporte } from '@/dados/esportes';
import { useTrilhas, type Exigencia, type NivelEditavel, type Trilha } from '@/dados/graduacao';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { mostrarData } from '@/dados/validar';
import { Amostra, maiuscula } from '@/telas/EscolherFaixa';
import { TrocarEsporte } from '@/telas/EscolherEsporte';
import { espaco } from '@/tema/tokens';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { Plus } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Segmentado } from '@/ui/Selecao';
import { Confirmacao, Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

const exigido = (e: Exigencia | undefined) => (e ? [e.aulas && `${e.aulas} aulas`, e.meses && (e.meses === 1 ? '1 mês' : `${e.meses} meses`), e.idade && `${e.idade} anos de idade`].filter(Boolean).join(', ') : '');

function resumo(n: NivelEditavel, primeira: boolean): string {
  const faixa = exigido(n.exigencias.find((e) => e.grau === 0));
  const graus = n.exigencias.filter((e) => e.grau > 0).length;
  return [primeira ? comPeca(n.esporte, 'Primeira faixa') : faixa ? `Para receber: ${faixa}` : 'Sem exigência para receber', n.grausMaximo === 0 ? (n.esporte ? '' : 'Sem graus') : `${n.grausMaximo} ${n.grausMaximo === 1 ? 'grau' : 'graus'}${graus < n.grausMaximo ? `, ${n.grausMaximo - graus} sem exigência` : ''}`].filter(Boolean).join('. ');
}

function FormularioTrilha({ trilha: t, aoFechar }: { trilha: Trilha | null; aoFechar: () => void }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [d, setD] = useState({ nome: t?.nome ?? '', criterio: t?.criterio ?? ('ano' as const), min: `${t?.idade_min ?? ''}`, max: `${t?.idade_max ?? ''}` });
  const [tentou, setTentou] = useState(false);
  const [erro, setErro] = useState<string>();
  const n = (v: string) => (v === '' ? null : Number(v));
  const invertida = d.min !== '' && d.max !== '' && Number(d.min) > Number(d.max);
  const salvar = async () => {
    setTentou(true);
    if (d.nome.trim().length < 2 || invertida) return;
    setErro(undefined);
    if (await executar(() => chamar('salvar_trilha', { p_academia: academia.id, p_trilha: t?.id ?? null, p: { nome: d.nome, criterio: d.criterio, idade_min: n(d.min), idade_max: n(d.max) } }), { sucesso: 'Trilha salva.', aoErro: setErro })) aoFechar();
  };
  return (
    <>
      <Campo rotulo="Nome da trilha" valor={d.nome} aoMudar={(nome) => setD({ ...d, nome })} maxLength={40} erro={tentou && d.nome.trim().length < 2 ? 'Dê um nome à trilha.' : undefined} />
      <View style={{ flexDirection: 'row', gap: espaco.sm }}>
        <View style={{ flex: 1 }}>
          <Campo rotulo="Idade de" valor={d.min} aoMudar={(v) => setD({ ...d, min: v.replace(/\D/g, '') })} inputMode="numeric" maxLength={2} />
        </View>
        <View style={{ flex: 1 }}>
          <Campo rotulo="Idade até" valor={d.max} aoMudar={(v) => setD({ ...d, max: v.replace(/\D/g, '') })} inputMode="numeric" maxLength={2} />
        </View>
      </View>
      {invertida && (
        <Texto cor="perigo" role="alert">
          A primeira idade precisa ser menor que a segunda.
        </Texto>
      )}
      <Texto variante="rotulo">Como contar a idade</Texto>
      <Segmentado
        rotulo="Como contar a idade"
        opcoes={[
          { valor: 'ano', titulo: 'No ano' },
          { valor: 'completa', titulo: 'Completa' },
        ]}
        valor={d.criterio}
        aoMudar={(criterio) => setD({ ...d, criterio })}
      />
      <Texto variante="legenda" cor="textoSuave">
        {d.criterio === 'ano' ? 'Vale a idade que a pessoa faz neste ano, mesmo antes do aniversário.' : 'Vale a idade já completada no dia.'}
      </Texto>
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <Botao titulo="Salvar trilha" largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}

export default function AjustesGraduacao() {
  const router = useRouter();
  const { academia, peca, pode, ehDono } = useAcademia();
  const trilhas = useTrilhas(academia.id);
  const { executar } = useAcao();
  const [edicao, setEdicao] = useState<Trilha | null>(null);
  const [visivel, setVisivel] = useState(false);
  const [vez, setVez] = useState(0);
  const [apagar, setApagar] = useState<Trilha | null>(null);
  const [trocar, setTrocar] = useState(false);
  const voltar = `/a/${academia.id}/ajustes`;
  if (!pode('graduacao.configurar')) return <SemPermissao voltar={() => router.replace(voltar as Href)} />;
  const abrir = (t: Trilha | null) => {
    setEdicao(t);
    setVez(vez + 1);
    setVisivel(true);
  };
  const faixa = (t: Trilha, n?: string) => router.push(`/a/${academia.id}/ajustes/graduacao/${t.id}${n ? `?faixa=${n}` : ''}` as Href);
  return (
    <Pagina estreita titulo={peca('Faixas e exigências')} texto="Mudar uma exigência vale para o próximo passo de cada aluno. As graduações já registradas não mudam." voltarPara={voltar}>
      <Cartao semPreenchimento>
        <Item
          titulo={nomeEsporte[academia.esporte ?? 'jiu_jitsu']}
          detalhe={academia.sistema ? `Escala da ${academia.sistema.toUpperCase()}` : 'Esporte desta academia'}
          fim={ehDono ? <Botao titulo="Trocar" rotulo="Trocar o esporte" variante="discreto" aoTocar={() => setTrocar(true)} /> : undefined}
          ultimo
        />
      </Cartao>
      <Folha aberta={trocar} titulo="Trocar o esporte" aoFechar={() => setTrocar(false)}>
        {trocar && <TrocarEsporte aoFechar={() => setTrocar(false)} />}
      </Folha>
      <Consulta consulta={trilhas}>
        {(lista) =>
          lista.map((t) => {
            const ativas = t.niveis.filter((n) => n.ativo);
            const retiradas = t.niveis.filter((n) => !n.ativo);
            return (
              <Secao key={t.id} titulo={t.nome} texto={[t.idade_min !== null && t.idade_max !== null ? `De ${t.idade_min} a ${t.idade_max} anos` : t.idade_min !== null ? `A partir de ${t.idade_min} anos` : t.idade_max !== null ? `Até ${t.idade_max} anos` : 'Qualquer idade', t.criterio === 'ano' ? 'contando a idade que faz no ano' : 'contando a idade completa'].join(', ')}>
                {t.conferida_em ? (
                  <Selo titulo={`Conferida em ${mostrarData(t.conferida_em)}`} tom="sucesso" />
                ) : (
                  <Cartao>
                    <Selo titulo="A conferir com a sua federação" tom="alerta" />
                    <Texto>Este é só um ponto de partida. Confira idades e tempos no regulamento da sua federação.{' '}
                      {(academia.esporte ?? 'jiu_jitsu') === 'jiu_jitsu' ? 'As quantidades de aulas são uma sugestão: cada academia decide a sua.' : 'Quantidade de aulas não vem preenchida: coloque a sua, se quiser.'}</Texto>
                    <Botao titulo="Já conferi" rotulo={`Já conferi a trilha ${t.nome}`} variante="secundario" aoTocar={() => void executar(() => chamar('mudar_trilha', { p_trilha: t.id, p_acao: 'conferir' }), { sucesso: 'Trilha marcada como conferida.' })} />
                  </Cartao>
                )}
                <Cartao semPreenchimento>
                  {t.niveis.length === 0 && (
                    <View style={{ padding: espaco.md }}>
                      <Texto cor="textoSuave">{peca('Nenhuma faixa nesta trilha ainda.')}</Texto>
                    </View>
                  )}
                  {[...ativas, ...retiradas].map((n, i) => (
                    <Item key={n.id} titulo={maiuscula(n.nome)} detalhe={n.ativo ? resumo(n, i === 0) : 'Retirada: não aparece para novas graduações'} inicio={<Amostra faixa={n} />} aoTocar={() => faixa(t, n.id)} ultimo={i === t.niveis.length - 1} />
                  ))}
                </Cartao>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
                  <Botao titulo={peca('Nova faixa')} rotulo={peca(`Nova faixa em ${t.nome}`)} icone={Plus} variante="secundario" aoTocar={() => faixa(t)} />
                  <Botao titulo="Editar trilha" rotulo={`Editar trilha ${t.nome}`} variante="discreto" aoTocar={() => abrir(t)} />
                  <Botao titulo="Apagar" rotulo={`Apagar trilha ${t.nome}`} variante="discreto" aoTocar={() => setApagar(t)} />
                </View>
              </Secao>
            );
          })
        }
      </Consulta>
      <Botao titulo="Nova trilha" icone={Plus} variante="secundario" largo aoTocar={() => abrir(null)} />
      <Folha aberta={visivel} titulo={edicao ? 'Editar trilha' : 'Nova trilha'} aoFechar={() => setVisivel(false)}>
        <FormularioTrilha key={vez} trilha={edicao} aoFechar={() => setVisivel(false)} />
      </Folha>
      <Confirmacao
        aberta={apagar !== null}
        titulo={`Apagar a trilha ${apagar?.nome ?? ''}?`}
        texto={peca('As faixas e exigências dela somem. Se algum aluno já foi graduado nela, o sistema não deixa apagar.')}
        acao="Apagar trilha"
        aoFechar={() => setApagar(null)}
        aoConfirmar={() => {
          const t = apagar;
          setApagar(null);
          if (t) void executar(() => chamar('mudar_trilha', { p_trilha: t.id, p_acao: 'apagar' }), { sucesso: 'Trilha apagada.' });
        }}
      />
    </Pagina>
  );
}
