import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { useAcesso } from '@/dados/acesso';
import { nomeSituacao } from '@/dados/alunos';
import { frequencia, useFamilia, useLinkAberto, useMinhasAulas, useTreinos } from '@/dados/familia';
import { emDia, paraAvisar, quando, reais, total, useMinhasCobrancas } from '@/dados/financeiro';
import { DIAS } from '@/dados/horarios';
import { useAgenda } from '@/dados/turmas';
import { diaDaSemana, hojeIso, idade, mostrarData, somarDias } from '@/dados/validar';
import { useTema } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Mensagem } from '@/ui/Estados';
import { CalendarCheck, CircleCheck, UserPlus, Users } from '@/ui/icones';
import { Secao } from '@/ui/Pagina';
import { Texto } from '@/ui/Texto';
import { AulasFamilia } from './AulasFamilia';
import { CheckinHoje } from './CheckinHoje';
import { FotoAluno } from './FotoAluno';
import { FaixaNoInicio } from './Jornada';
import { EventosNoInicio } from './Eventos';
import { VideosNoInicio } from './Videos';
import { Pedidos } from './Pedidos';

/** Lado a lado quando cabe; um embaixo do outro no celular. */
const FILEIRA = { flexDirection: 'row', flexWrap: 'wrap', gap: espaco.md } as const;
const LADO = { flexGrow: 1, flexBasis: 280 } as const;

const DIAS_A_FRENTE = 7;
const quandoE = (d: string) => (d === hojeIso() ? 'Hoje' : d === somarDias(hojeIso(), 1) ? 'Amanhã' : `${DIAS[diaDaSemana(d)]}, ${mostrarData(d).slice(0, 5)}`);

function Proximas() {
  const { academia } = useAcademia();
  const [todas, setTodas] = useState(false);
  const agenda = useAgenda(academia.id, hojeIso(), DIAS_A_FRENTE);
  const minhas = useMinhasAulas(academia.id, hojeIso(), DIAS_A_FRENTE);
  return (
    <Secao titulo="Próximas aulas" texto="Reserve ou cancele até a hora de começar.">
      <Consulta consulta={agenda} linhas={3}>
        {({ aulas }) => (
          <Consulta consulta={minhas} linhas={3}>
            {(m) => {
              const linhas = aulas
                .filter((a) => !a.terminou && a.situacao === 'agendada')
                .flatMap((a) =>
                  m
                    .filter((x) => x.aula_id === a.id)
                    .map((x) => ({ chave: `${a.id}${x.aluno_id}`, aula: a.id, aluno: x.aluno_id, nome: x.nome.split(' ')[0], estado: x.estado, titulo: `${x.nome.split(' ')[0]}: ${a.turma}`, detalhe: `${quandoE(a.data)} às ${a.hora}` })),
                );
              if (linhas.length === 0)
                return (
                  <Cartao>
                    <Texto cor="textoSuave">Nenhuma aula nos próximos {DIAS_A_FRENTE} dias. Para entrar em uma turma, fale com a academia.</Texto>
                  </Cartao>
                );
              return (
                <>
                  <AulasFamilia linhas={todas ? linhas : linhas.slice(0, 6)} />
                  {linhas.length > 6 && !todas && <Botao titulo="Ver a semana toda" variante="secundario" aoTocar={() => setTodas(true)} />}
                </>
              );
            }}
          </Consulta>
        )}
      </Consulta>
    </Secao>
  );
}

function Treinos() {
  const { cores } = useTema();
  const router = useRouter();
  const { academia } = useAcademia();
  const treinos = useTreinos(academia.id);
  if (treinos.data?.length === 0) return null;
  return (
    <Secao titulo="Treinos deste mês">
      <Cartao semPreenchimento>
        <Consulta consulta={treinos} linhas={1}>
          {(lista) =>
            lista.map((t, i) => (
              <Item key={t.id} titulo={lista.length === 1 ? frequencia(t) : `${t.nome.split(' ')[0]}: ${frequencia(t).toLowerCase()}`} detalhe={t.ultimo ? `Último em ${mostrarData(t.ultimo)}` : 'Nenhuma presença confirmada ainda'} inicio={<CalendarCheck size={24} color={cores.destaqueTexto} />} aoTocar={() => router.push(`/a/${academia.id}/familia/${t.id}/treinos` as Href)} ultimo={i === lista.length - 1} />
            ))
          }
        </Consulta>
      </Cartao>
    </Secao>
  );
}

function AvisoPagamento() {
  const { cores } = useTema();
  const router = useRouter();
  const { academia } = useAcademia();
  const todas = useMinhasCobrancas(academia.id).data ?? [];
  const lista = paraAvisar(todas, hojeIso());
  const situacao = emDia(todas, hojeIso());
  if (situacao)
    return (
      <Cartao semPreenchimento>
        <Item titulo={situacao.titulo} detalhe={situacao.detalhe} inicio={<CircleCheck size={24} color={cores.sucesso} />} aoTocar={() => router.push(`/a/${academia.id}/pagamentos` as Href)} ultimo />
      </Cartao>
    );
  return lista.slice(0, 2).map((c) => (
    <Cartao key={c.id}>
      <View>
        <Texto variante="destaque">
          {c.descricao}: {reais(total(c))}
        </Texto>
        <Texto cor="textoSuave">
          {c.alunos.join(', ')}. {quando(c)}
        </Texto>
      </View>
      <Botao titulo="Ver pagamento" rotulo={`Ver pagamento de ${c.alunos.join(', ')}`} variante="secundario" aoTocar={() => router.push(`/a/${academia.id}/pagamentos/${c.id}` as Href)} />
    </Cartao>
  ));
}

/** Casa de alunos e responsáveis: pessoas, pendências e próximas aulas. */
export function PainelFamilia() {
  const router = useRouter();
  const { academia } = useAcademia();
  const { data: acesso } = useAcesso();
  const familia = useFamilia(academia.id);
  const link = useLinkAberto(academia.id);
  const pedidos = acesso?.pedidos ?? [];
  return (
    <>
      <Consulta consulta={familia} linhas={2}>
        {(pessoas) => (
          <>
            {pessoas.length > 0 && <CheckinHoje />}
            <AvisoPagamento />
            {pessoas.some((p) => p.situacao === 'ativo') && (
              <View style={{ gap: espaco.md }}>
                <View style={FILEIRA}>
            {pessoas
              .filter((p) => p.cuida && p.saude !== 'respondida' && p.situacao === 'ativo')
              .map((p) => (
                <Cartao key={p.id} style={LADO}>
                  <View>
                    <Texto variante="destaque">Saúde de {p.nome.split(' ')[0]}</Texto>
                    <Texto cor="textoSuave">{p.saude === 'vencida' ? 'As respostas têm mais de um ano.' : 'Faltam perguntas rápidas, que ajudam a treinar com segurança.'}</Texto>
                  </View>
                  <Botao titulo="Responder" rotulo={`Responder saúde de ${p.nome}`} aoTocar={() => router.push(`/a/${academia.id}/familia/${p.id}/saude` as Href)} />
                </Cartao>
              ))}
                </View>
                <View style={FILEIRA}>
            {pessoas
              .filter((p) => p.situacao === 'ativo')
              .map((p) => (
                <View key={p.id} style={LADO}>
                  <FaixaNoInicio aluno={p.id} nome={pessoas.length > 1 ? p.nome : undefined} />
                </View>
              ))}
                </View>
              </View>
            )}
            {pessoas.length > 0 && <Treinos />}
            {pessoas.length > 0 && <Proximas />}
            {pessoas.length > 0 && <EventosNoInicio />}
            {pessoas.length > 0 && <VideosNoInicio />}
            <Secao titulo={pessoas.length === 1 && pessoas[0].eu ? 'Sua ficha' : 'Quem treina'}>
              <Cartao semPreenchimento>
                {pessoas.length === 0 && <Mensagem icone={Users} titulo="Ninguém por aqui" texto="Quando um aluno estiver ligado à sua conta, ele aparece aqui." />}
                {pessoas.map((p, i) => (
                  <Item
                    key={p.id}
                    titulo={p.eu ? `${p.nome} (você)` : p.nome}
                    detalhe={`${idade(p.nascimento)} anos. Matrícula ${p.matricula}`}
                    inicio={<FotoAluno nome={p.nome} foto={p.foto} />}
                    fim={p.situacao === 'ativo' ? undefined : <Selo titulo={nomeSituacao[p.situacao]} tom={p.situacao === 'trancado' ? 'alerta' : 'neutro'} />}
                    aoTocar={() => router.push(`/a/${academia.id}/familia/${p.id}` as Href)}
                    ultimo={i === pessoas.length - 1}
                  />
                ))}
              </Cartao>
              {link.data && !pessoas.some((p) => p.eu && !p.cuida) && <Botao titulo="Matricular mais alguém" icone={UserPlus} variante="secundario" aoTocar={() => router.push(`/matricula/${link.data}` as Href)} />}
            </Secao>
          </>
        )}
      </Consulta>
      <Pedidos pedidos={pedidos} />
    </>
  );
}
