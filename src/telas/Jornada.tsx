import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { nomeDoPasso, oQueFalta, useJornada, type Jornada as Dados, type Registro } from '@/dados/graduacao';
import { useAcademia } from '@/dados/Academia';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { hojeIso, mostrarData } from '@/dados/validar';
import { espaco } from '@/tema/tokens';
import { Cartao, Item, Progresso } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { descreverFaixa, Faixa, nomeGraduacao } from '@/ui/Faixa';
import { Award } from '@/ui/icones';
import { Secao } from '@/ui/Pagina';
import { Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';
import { Amostra } from './EscolherFaixa';
import { Graduar, InformarFaixa } from './Graduar';

/** A faixa de hoje e quanto falta para o próximo passo. */
export function CartaoFaixa({ j, nome }: { j: Dados; nome?: string }) {
  const { peca } = useAcademia();
  if (!j.informada)
    return (
      <Cartao>
        <Texto cor="textoSuave">{peca(nome ? `A faixa de ${nome} ainda não foi informada.` : 'A faixa ainda não foi informada.')} O professor registra.</Texto>
      </Cartao>
    );
  const p = j.proximo;
  const falta = p ? oQueFalta(p, hojeIso()) : [];
  const passo = p && nomeDoPasso(p);
  const aulas = p && p.tipo !== 'trilha' ? p.exige.aulas : null;
  return (
    <Cartao semPreenchimento>
      <View style={{ padding: espaco.lg, paddingBottom: espaco.md }}>
        {nome && <Texto variante="rotulo">{nome}</Texto>}
        <Texto variante="subtitulo">{descreverFaixa(j.faixa, j.grau)}</Texto>
        <Texto variante="rotulo" cor="textoSuave">
          Desde {mostrarData(j.desde)}
          {j.grau > 0 && j.faixa_desde !== j.desde ? peca(`. Na faixa desde ${mostrarData(j.faixa_desde)}`) : ''}
        </Texto>
      </View>
      <Faixa desenho={j.faixa} graus={j.grau} progresso={p?.tipo === 'grau' ? (p.progresso ?? undefined) : undefined} altura={56} sangrada />
      <View style={{ padding: espaco.lg, gap: espaco.sm }}>
        {p && p.tipo !== 'trilha' && aulas ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: espaco.xs }}>
            <Texto variante="numero">{p.tem.aulas}</Texto>
            <Texto cor="textoSuave">de {aulas} aulas</Texto>
          </View>
        ) : null}
        {p && p.progresso !== null && p.tipo !== 'trilha' && <Progresso valor={p.progresso} rotulo={`Caminho até ${p.tipo === 'faixa' ? 'a' : 'o'} ${passo}`} />}
        <Texto variante="rotulo" cor="textoSuave">
          {!p
            ? 'Última graduação desta trilha.'
            : p.tipo === 'trilha'
              ? peca('Pela idade, já pode passar para outra trilha. O professor escolhe a faixa.')
              : p.livre
                ? `Próximo passo: ${passo}. A academia não definiu exigências: o professor decide.`
                : p.apto
                  ? `Cumpre o exigido para ${p.tipo === 'faixa' ? 'a' : 'o'} ${passo}. Quem gradua é o professor.`
                  : `Para ${p.tipo === 'faixa' ? 'a' : 'o'} ${passo}: ${falta.map((x) => x.charAt(0).toLowerCase() + x.slice(1)).join(', ')}. Quem gradua é o professor.`}
        </Texto>
      </View>
    </Cartao>
  );
}

function Anular({ registro: r, aoFechar }: { registro: Registro; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const [motivo, setMotivo] = useState('');
  const [tentou, setTentou] = useState(false);
  const curto = motivo.trim().length < 5;
  return (
    <>
      <Texto>
        {descreverFaixa(r.faixa, r.grau)}, de {mostrarData(r.data)}. O registro continua no histórico, marcado como anulado, e o certificado deixa de valer.
      </Texto>
      <Campo rotulo="Motivo" valor={motivo} aoMudar={setMotivo} maxLength={500} multiline erro={tentou && curto ? 'Escreva o motivo da anulação.' : undefined} />
      <Botao
        titulo="Anular graduação"
        variante="perigo"
        largo
        carregando={executando}
        aoTocar={() => {
          setTentou(true);
          if (!curto) void executar(() => chamar('anular_graduacao', { p_graduacao: r.id, p_motivo: motivo }), { sucesso: 'Graduação anulada.' }).then((ok) => ok && aoFechar());
        }}
      />
    </>
  );
}

const detalhe = (r: Registro) =>
  [mostrarData(r.data), r.tipo === 'inicial' ? 'Informada ao entrar no sistema' : r.por ? `Por ${r.por}` : null, r.observacao, r.justificativa ? `Justificativa: ${r.justificativa}` : null, r.anulada_em ? `Anulada: ${r.anulada_motivo ?? 'sem motivo'}` : null].filter((x) => x !== null)
    .map((x) => x.trim())
    // Quem escreve já pode ter terminado a frase.
    .map((x, i, l) => (i === l.length - 1 || /[.!?]$/.test(x) ? x : `${x}.`))
    .join(' ');

/** Linha do tempo das faixas. `id` e `nome` do aluno; os botões aparecem para quem pode. */
export function Jornada({ aluno, nome }: { aluno: string; nome: string }) {
  const router = useRouter();
  const { peca } = useAcademia();
  const jornada = useJornada(aluno);
  const [folha, setFolha] = useState<'graduar' | 'informar' | Registro | null>(null);
  const [visivel, setVisivel] = useState(false);
  const abrir = (f: NonNullable<typeof folha>) => {
    setFolha(f);
    setVisivel(true);
  };
  const fechar = () => setVisivel(false);
  return (
    <Secao titulo="Graduação">
      <Consulta consulta={jornada} linhas={2}>
        {(j) => {
          const pessoa = { id: aluno, nome, ...j };
          const atual = j.historico.find((r) => !r.anulada_em);
          return (
            <>
              <CartaoFaixa j={j} />
              {(j.informada ? j.pode || (j.pode_anular && atual) : j.pode_informar) && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
                  {!j.informada && <Botao titulo={peca('Informar a faixa atual')} aoTocar={() => abrir('informar')} />}
                  {j.informada && j.pode && <Botao titulo="Graduar" icone={Award} aoTocar={() => abrir('graduar')} />}
                  {j.informada && j.pode_anular && atual && <Botao titulo="Anular a última" variante="secundario" aoTocar={() => abrir(atual)} />}
                </View>
              )}
              {j.historico.length > 0 && (
                <Cartao semPreenchimento>
                  {j.historico.map((r, i) => (
                    <Item
                      key={r.id}
                      titulo={`${nomeGraduacao(r.faixa, r.grau)}${r.anulada_em ? ' (anulada)' : ''}`}
                      detalhe={detalhe(r)}
                      inicio={<Amostra faixa={r.faixa} />}
                      fim={r.codigo ? <Botao titulo="Certificado" rotulo={`Certificado: ${descreverFaixa(r.faixa, r.grau)}`} variante="discreto" aoTocar={() => router.push(`/c/${r.codigo}` as Href)} /> : undefined}
                      ultimo={i === j.historico.length - 1}
                    />
                  ))}
                </Cartao>
              )}
              <Folha aberta={visivel} titulo={folha === 'graduar' ? `Graduar ${nome.split(' ')[0]}` : folha === 'informar' ? peca('Faixa atual') : 'Anular graduação'} aoFechar={fechar}>
                {visivel && folha === 'graduar' && <Graduar pessoas={[pessoa]} aoFechar={fechar} />}
                {visivel && folha === 'informar' && <InformarFaixa pessoas={[pessoa]} aoFechar={fechar} />}
                {visivel && folha !== null && typeof folha === 'object' && <Anular registro={folha} aoFechar={fechar} />}
              </Folha>
            </>
          );
        }}
      </Consulta>
    </Secao>
  );
}

/** No início de quem treina: só a faixa, sem histórico. */
export function FaixaNoInicio({ aluno, nome }: { aluno: string; nome?: string }) {
  const jornada = useJornada(aluno);
  return <Consulta consulta={jornada} linhas={1}>{(j) => <CartaoFaixa j={j} nome={nome} />}</Consulta>;
}
