import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { useUnidades } from '@/dados/consultas';
import { useMinhasAulas, type MinhaAula } from '@/dados/familia';
import { DIAS, DIAS_CURTOS } from '@/dados/horarios';
import { fimDaAula, nomes, ocupacao, useAgenda, type Aula } from '@/dados/turmas';
import { diaDaSemana, hojeIso, inicioDaSemana, mostrarData, somarDias } from '@/dados/validar';
import { daFamilia, LinhaAula, seloDaAula } from '@/telas/LinhaAula';
import { useFormato, useTema } from '@/tema/Tema';
import { espaco, raio } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { Botao, BotaoIcone } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Mensagem } from '@/ui/Estados';
import { CalendarDays, CalendarX, ChevronLeft, ChevronRight } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';
import { Filtro } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';
import { Toque } from '@/ui/Toque';

const curta = (iso: string) => mostrarData(iso).slice(0, 5);

function CartaoAula({ aula, minhas }: { aula: Aula; minhas?: MinhaAula[] }) {
  const { cores } = useTema();
  const router = useRouter();
  const { academia } = useAcademia();
  const cancelada = aula.situacao === 'cancelada';
  return (
    <Toque
      role="link"
      onPress={() => router.push(`/a/${academia.id}/agenda/${aula.id}` as Href)}
      aria-label={[`${aula.turma}, ${aula.hora} às ${fimDaAula(aula)}`, cancelada ? 'Cancelada' : ocupacao(aula), nomes(aula.professores), daFamilia(aula.id, minhas)].filter(Boolean).join('. ')}
      style={{ padding: espaco.sm, gap: 2, borderRadius: raio.md, backgroundColor: cancelada ? 'transparent' : cores.superficie, borderWidth: 1, borderColor: cancelada ? cores.borda : aula.minha ? cores.destaqueTexto : cores.superficie }}>
      <Texto variante="legenda" cor="textoSuave">
        {aula.hora} às {fimDaAula(aula)}
      </Texto>
      <Texto variante="rotulo" numberOfLines={2}>
        {aula.turma}
      </Texto>
      <Texto variante="legenda" cor="textoSuave" numberOfLines={2}>
        {nomes(aula.professores)}
      </Texto>
      {daFamilia(aula.id, minhas) !== '' && (
        <Texto variante="legenda" cor="destaqueTexto">
          {daFamilia(aula.id, minhas)}
        </Texto>
      )}
      {seloDaAula(aula) ?? (
        <Texto variante="legenda" cor="textoSuave">
          {aula.ocupadas}/{aula.vagas}
        </Texto>
      )}
    </Toque>
  );
}

export default function Agenda() {
  const router = useRouter();
  const { cores } = useTema();
  const computador = useFormato() === 'computador';
  const { academia, pode, ehProfessor, ehFamilia } = useAcademia();
  // Dia e filtros ficam no endereço: voltar da aula devolve a mesma tela.
  const filtros = useLocalSearchParams<{ dia?: string; unidade?: string; todas?: string }>();
  const unidades = useUnidades(academia.id);
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(filtros.dia ?? '') ? filtros.dia! : hojeIso();
  const inicio = inicioDaSemana(dia);
  const agenda = useAgenda(academia.id, inicio, 7);
  const { data: minhas } = useMinhasAulas(academia.id, inicio, 7, ehFamilia);
  const semana = Array.from({ length: 7 }, (_, i) => somarDias(inicio, i));
  const varias = (unidades.data?.length ?? 0) > 1;
  const soMinhas = ehProfessor && filtros.todas !== 'sim';
  const ir = (d: string) => router.setParams({ dia: d });

  return (
    <Pagina titulo="Agenda" acao={pode('turmas.gerenciar') ? <Botao titulo="Nova turma" variante="secundario" aoTocar={() => router.push(`/a/${academia.id}/turmas/nova` as Href)} /> : undefined}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: computador ? espaco.xs : 0 }}>
        <BotaoIcone icone={ChevronLeft} rotulo="Semana anterior" aoTocar={() => ir(somarDias(dia, -7))} />
        <Texto variante="destaque" centro style={{ flex: computador ? undefined : 1, minWidth: computador ? 130 : 0 }} role="status">
          {curta(semana[0])} a {curta(semana[6])}
        </Texto>
        <BotaoIcone icone={ChevronRight} rotulo="Próxima semana" aoTocar={() => ir(somarDias(dia, 7))} />
        {dia !== hojeIso() && <Botao titulo="Hoje" variante="discreto" aoTocar={() => ir(hojeIso())} />}
      </View>
      {(ehProfessor || varias) && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
          {ehProfessor && <Filtro titulo="Minhas aulas" ativo={soMinhas} aoMudar={(v) => router.setParams({ todas: v ? '' : 'sim' })} />}
          {varias && unidades.data!.map((u) => <Filtro key={u.id} titulo={u.nome} ativo={filtros.unidade === u.id} aoMudar={(v) => router.setParams({ unidade: v ? u.id : '' })} />)}
        </View>
      )}
      <Consulta consulta={agenda} linhas={4}>
        {({ hoje, aulas }) => {
          const visiveis = aulas.filter((a) => (!soMinhas || a.minha) && (!filtros.unidade || a.unidade_id === filtros.unidade));
          const do_dia = (d: string) => visiveis.filter((a) => a.data === d);
          if (computador)
            return visiveis.length === 0 ? (
              <Mensagem icone={CalendarX} titulo="Nenhuma aula nesta semana" texto={soMinhas ? 'Retire o filtro Minhas aulas para ver a grade toda.' : 'As aulas aparecem quando uma turma tem horário.'} />
            ) : (
              <ScrollView horizontal contentContainerStyle={{ width: '100%', minWidth: 7 * 128 + 6 * espaco.xs }}>
                <View style={{ flexDirection: 'row', gap: espaco.xs, flex: 1 }}>
                  {semana.map((d) => (
                    <View key={d} style={{ flex: 1, minWidth: 128, gap: espaco.xs }}>
                      <View style={{ paddingBottom: espaco.xs, borderBottomWidth: 2, borderColor: d === hoje ? cores.destaqueTexto : cores.borda }}>
                        <Texto variante="rotulo" cor={d === hoje ? 'destaqueTexto' : 'texto'}>
                          {DIAS[diaDaSemana(d)]}
                        </Texto>
                        <Texto variante="legenda" cor="textoSuave">
                          {curta(d)}
                        </Texto>
                      </View>
                      {do_dia(d).map((a) => (
                        <CartaoAula key={a.id} aula={a} minhas={minhas} />
                      ))}
                    </View>
                  ))}
                </View>
              </ScrollView>
            );
          const lista = do_dia(dia);
          return (
            <>
              <View role="radiogroup" aria-label="Dia da semana" style={{ flexDirection: 'row', marginHorizontal: -10 }}>
                {semana.map((d) => {
                  const ativo = d === dia;
                  return (
                    <Toque
                      key={d}
                      role="radio"
                      aria-checked={ativo}
                      aria-label={`${DIAS[diaDaSemana(d)]}, ${curta(d)}, ${do_dia(d).length} ${do_dia(d).length === 1 ? 'aula' : 'aulas'}`}
                      onPress={() => ir(d)}
                      style={{ flex: 1, minWidth: 0, minHeight: 64, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: raio.md, backgroundColor: ativo ? cores.destaqueSuave : 'transparent' }}>
                      <Texto variante="legenda" cor={ativo || d === hoje ? 'destaqueTexto' : 'textoSuave'} maxFontSizeMultiplier={1.2}>
                        {DIAS_CURTOS[diaDaSemana(d)]}
                      </Texto>
                      <Texto variante="destaque" cor={ativo ? 'destaqueTexto' : 'texto'} maxFontSizeMultiplier={1.2}>
                        {d.slice(8)}
                      </Texto>
                      <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: do_dia(d).length > 0 ? cores.destaqueTexto : 'transparent' }} />
                    </Toque>
                  );
                })}
              </View>
              <Cartao semPreenchimento>
                {lista.length === 0 ? (
                  <Mensagem icone={CalendarDays} titulo={`Nenhuma aula ${d_semana(dia)}`} texto={soMinhas ? 'Retire o filtro Minhas aulas para ver todas.' : 'Escolha outro dia da semana.'} />
                ) : (
                  lista.map((a, i) => <LinhaAula key={a.id} aula={a} minhas={minhas} comUnidade={varias && !filtros.unidade} ultimo={i === lista.length - 1} />)
                )}
              </Cartao>
            </>
          );
        }}
      </Consulta>
    </Pagina>
  );
}

const d_semana = (d: string) => {
  const n = diaDaSemana(d);
  return `${n === 0 || n === 6 ? 'no' : 'na'} ${DIAS[n].toLowerCase()}`;
};
