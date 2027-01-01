import { useState } from 'react';
import { View } from 'react-native';

import { usePresencas, type Presencas as Dados } from '@/dados/presenca';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { hojeIso, mostrarData, nomeDoMes, semanasDoMes, somarMeses } from '@/dados/validar';
import { useTema } from '@/tema/Tema';
import { espaco, raio } from '@/tema/tokens';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao, BotaoIcone } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { Check, ChevronLeft, ChevronRight, Clock } from '@/ui/icones';
import { Secao } from '@/ui/Pagina';
import { Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

const INICIAIS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

function Calendario({ mes, d }: { mes: string; d: Dados }) {
  const { cores } = useTema();
  const hoje = hojeIso();
  return (
    <View style={{ gap: espaco.xxs, width: '100%', maxWidth: 420, alignSelf: 'center' }}>
      <View aria-hidden style={{ flexDirection: 'row' }}>
        {INICIAIS.map((x, i) => (
          <Texto key={i} variante="legenda" cor="textoSuave" centro style={{ flex: 1 }}>
            {x}
          </Texto>
        ))}
      </View>
      {semanasDoMes(mes).map((s, i) => (
        <View key={i} style={{ flexDirection: 'row' }}>
          {s.map((dia, j) => {
            const treinos = d.treinos.filter((t) => t.data === dia);
            const certo = treinos.some((t) => t.situacao === 'confirmada');
            const Icone = certo ? Check : Clock;
            return (
              <View key={j} style={{ flex: 1, alignItems: 'center', paddingVertical: 2 }}>
                {dia && (
                  <View
                    role="img"
                    aria-label={`Dia ${Number(dia.slice(8))}: ${certo ? 'treinou' : treinos.length > 0 ? 'esperando confirmação' : 'sem treino'}`}
                    style={{ width: 40, height: 40, borderRadius: raio.md, alignItems: 'center', justifyContent: 'center', borderWidth: dia === hoje ? 2 : 0, borderColor: cores.bordaControle, backgroundColor: certo ? cores.sucessoFundo : treinos.length > 0 ? cores.alertaFundo : 'transparent' }}>
                    <Texto variante="legenda" cor={certo ? 'sucesso' : treinos.length > 0 ? 'alerta' : 'textoSuave'} maxFontSizeMultiplier={1.3}>
                      {Number(dia.slice(8))}
                    </Texto>
                    {treinos.length > 0 && <Icone size={12} color={certo ? cores.sucesso : cores.alerta} strokeWidth={3} />}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function Limite({ aluno, atual, aoFechar }: { aluno: string; atual: number | null; aoFechar: () => void }) {
  const { executar, executando } = useAcao();
  const [valor, setValor] = useState(atual ? `${atual}` : '');
  const n = Number(valor);
  const errado = valor !== '' && (n < 1 || n > 14);
  const salvar = (v: number | null, sucesso: string) => void executar(() => chamar('definir_limite', { p_aluno: aluno, p_limite: v }), { sucesso }).then((ok) => ok && aoFechar());
  return (
    <>
      <Campo rotulo="Treinos por semana" valor={valor} aoMudar={(v) => setValor(v.replace(/\D/g, '').slice(0, 2))} inputMode="numeric" ajuda="De segunda a domingo. Com o limite usado, o check-in fica bloqueado. A equipe ainda pode incluir o aluno na chamada." erro={errado ? 'Informe de 1 a 14.' : undefined} />
      <Botao titulo="Salvar limite" largo desativado={valor === '' || errado} carregando={executando} aoTocar={() => salvar(n, 'Limite salvo.')} />
      {atual !== null && <Botao titulo="Tirar o limite" variante="secundario" largo aoTocar={() => salvar(null, 'Sem limite de treinos.')} />}
    </>
  );
}

const Numero = ({ valor, rotulo }: { valor: string; rotulo: string }) => (
  <View style={{ flexGrow: 1, flexBasis: 90 }}>
    <Texto variante="numero">{valor}</Texto>
    <Texto variante="legenda" cor="textoSuave">
      {rotulo}
    </Texto>
  </View>
);

/** Calendário do mês, total e sequência. Igual para a família e para a equipe. */
export function Presencas({ aluno, podeLimitar }: { aluno: string; podeLimitar?: boolean }) {
  const [mes, setMes] = useState(`${hojeIso().slice(0, 7)}-01`);
  const [limite, setLimite] = useState(false);
  const consulta = usePresencas(aluno, mes);
  const atual = mes.slice(0, 7) === hojeIso().slice(0, 7);
  return (
    <Secao titulo="Presenças">
      <Cartao>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <BotaoIcone icone={ChevronLeft} rotulo="Mês anterior" aoTocar={() => setMes(somarMeses(mes, -1))} />
          <Texto variante="destaque" centro role="status" style={{ flex: 1 }}>
            {nomeDoMes(mes)}
          </Texto>
          {atual ? <View style={{ width: 44 }} /> : <BotaoIcone icone={ChevronRight} rotulo="Próximo mês" aoTocar={() => setMes(somarMeses(mes, 1))} />}
        </View>
        <Consulta consulta={consulta} linhas={3}>
          {(d) => {
            const noMes = d.treinos.filter((t) => t.situacao === 'confirmada').length;
            return (
              <>
                <Calendario mes={mes} d={d} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.md }}>
                  <Numero valor={`${noMes}`} rotulo="no mês" />
                  <Numero valor={d.limite ? `${d.semana}/${d.limite}` : `${d.semana}`} rotulo="nesta semana" />
                  <Numero valor={`${d.sequencia}`} rotulo={d.sequencia === 1 ? 'semana seguida' : 'semanas seguidas'} />
                  <Numero valor={`${d.total}`} rotulo="no total" />
                </View>
                {podeLimitar && <Botao titulo={d.limite ? `Limite: ${d.limite} por semana${d.limite_proprio ? '' : ', do plano'}` : 'Definir limite por semana'} variante="secundario" aoTocar={() => setLimite(true)} />}
                <Folha aberta={limite} titulo="Limite de treinos" aoFechar={() => setLimite(false)}>
                  {limite && <Limite aluno={aluno} atual={d.limite_proprio} aoFechar={() => setLimite(false)} />}
                </Folha>
              </>
            );
          }}
        </Consulta>
      </Cartao>
      {(consulta.data?.treinos.length ?? 0) > 0 && (
        <Cartao semPreenchimento>
          {consulta.data!.treinos.toReversed().map((t, i, l) => (
            <Item key={t.aula} titulo={t.turma} detalhe={`${mostrarData(t.data)}, às ${t.hora}${t.atrasado ? '. Com atraso' : ''}`} fim={t.situacao === 'pendente' ? <Selo titulo="Esperando" tom="alerta" /> : undefined} ultimo={i === l.length - 1} />
          ))}
        </Cartao>
      )}
    </Secao>
  );
}
