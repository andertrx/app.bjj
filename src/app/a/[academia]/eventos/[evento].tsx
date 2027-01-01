import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { idadesDoEvento, mostrarResultados, nomeTipo, quandoEvento, situacaoInscricao, useEvento, vagasDoEvento, type EventoCompleto, type Inscricao } from '@/dados/eventos';
import { reais } from '@/dados/financeiro';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { hojeIso, mostrarData } from '@/dados/validar';
import { EventoEquipe } from '@/telas/EventoEquipe';
import { Linha } from '@/telas/Linha';
import { espaco } from '@/tema/tokens';
import { Cartao, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Pagina, Secao } from '@/ui/Pagina';
import { Confirmacao } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

const primeiro = (nome: string) => nome.split(' ')[0];

/** Inscrição de quem é da casa: a própria pessoa e as crianças de quem cuida. */
function DaFamilia({ e }: { e: EventoCompleto }) {
  const router = useRouter();
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [inscrever, setInscrever] = useState<EventoCompleto['pessoas'][number] | null>(null);
  const [sair, setSair] = useState<Inscricao | null>(null);
  const [aberta, setAberta] = useState<'entrar' | 'sair' | null>(null);
  // Quem não pode e nunca vai poder só aparece se ninguém mais puder.
  const podem = e.pessoas.filter((p) => !p.impede);
  const nao = e.cancelado || e.comecou ? [] : e.pessoas.filter((p) => p.impede);
  if (e.minhas.length === 0 && podem.length === 0 && nao.length === 0) return null;
  const entrar = (p: EventoCompleto['pessoas'][number]) => void executar(() => chamar('inscrever_no_evento', { p_evento: e.id, p_aluno: p.id, p_preco: e.preco }), { sucesso: e.preco > 0 ? 'Inscrição feita. Agora é só pagar.' : 'Inscrição feita.' });
  return (
    <Secao titulo="Sua inscrição">
      {e.minhas.map((i) => (
        <Cartao key={i.id}>
          <View>
            <Texto variante="destaque">{i.nome}</Texto>
            <Texto cor="textoSuave">{i.resultados.length > 0 ? mostrarResultados(i.resultados) : e.cancelado && i.pagamento !== null ? 'Pagamento feito. A academia combina a devolução.' : e.comecou && i.presente ? 'Presença confirmada' : situacaoInscricao(i)}</Texto>
          </View>
          {!e.cancelado && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
              {i.pagamento === 'aberta' && i.cobranca && <Botao titulo={`Pagar ${reais(e.preco)}`} rotulo={`Pagar ${reais(e.preco)} da inscrição de ${primeiro(i.nome)}`} aoTocar={() => router.push(`/a/${academia.id}/pagamentos/${i.cobranca}` as Href)} />}
              {!e.comecou && (i.pagamento === null || i.pagamento === 'aberta') && (
                <Botao
                  titulo="Cancelar inscrição"
                  rotulo={`Cancelar inscrição de ${primeiro(i.nome)}`}
                  variante="discreto"
                  aoTocar={() => {
                    setSair(i);
                    setAberta('sair');
                  }}
                />
              )}
            </View>
          )}
        </Cartao>
      ))}
      {podem.map((p) => (
        <Botao
          key={p.id}
          titulo={`Inscrever ${primeiro(p.nome)}`}
          largo
          carregando={executando}
          aoTocar={() => {
            if (e.preco === 0) return entrar(p);
            setInscrever(p);
            setAberta('entrar');
          }}
        />
      ))}
      {nao.map((p) => (
        <Texto key={p.id} cor="textoSuave">
          {primeiro(p.nome)}: {p.impede}
        </Texto>
      ))}
      <Confirmacao
        aberta={aberta === 'entrar'}
        tom="primario"
        titulo={`Inscrever ${primeiro(inscrever?.nome ?? '')}?`}
        texto={`A inscrição custa ${reais(e.preco)}. Você tem até 3 dias para pagar, sem passar do dia do evento. Sem o pagamento, a vaga pode ser liberada.`}
        acao={`Inscrever por ${reais(e.preco)}`}
        aoFechar={() => setAberta(null)}
        aoConfirmar={() => {
          setAberta(null);
          if (inscrever) entrar(inscrever);
        }}
      />
      <Confirmacao
        aberta={aberta === 'sair'}
        titulo={`Cancelar inscrição de ${primeiro(sair?.nome ?? '')}?`}
        texto="A vaga fica livre para outra pessoa."
        acao="Confirmar cancelamento"
        aoFechar={() => setAberta(null)}
        aoConfirmar={() => {
          setAberta(null);
          if (sair) void executar(() => chamar('cancelar_inscricao', { p_inscricao: sair.id }), { sucesso: 'Inscrição cancelada.' });
        }}
      />
    </Secao>
  );
}

export default function VerEvento() {
  const { evento: id } = useLocalSearchParams<{ evento: string }>();
  const { academia } = useAcademia();
  const consulta = useEvento(id);
  return (
    <Pagina titulo={consulta.data?.titulo ?? 'Evento'} voltarPara={`/a/${academia.id}/eventos`}>
      <Consulta consulta={consulta}>
        {(e) => (
          <>
            <Cartao>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
                <Selo titulo={nomeTipo[e.tipo]} tom="info" />
                {e.cancelado && <Selo titulo="Cancelado" tom="perigo" />}
                {!e.publicado && <Selo titulo="Rascunho" tom="alerta" />}
              </View>
              {e.cancelado && <Texto>{e.motivo}</Texto>}
              <Linha rotulo="Quando" valor={quandoEvento(e)} />
              <Linha rotulo="Onde" valor={e.local} />
              <Linha rotulo="Para quem" valor={idadesDoEvento(e)} />
              <Linha rotulo="Preço" valor={e.preco > 0 ? `${reais(e.preco)} por pessoa` : 'De graça'} />
              {!e.cancelado && !e.comecou && <Linha rotulo="Vagas" valor={vagasDoEvento(e)} />}
              {!e.cancelado && !e.comecou && e.inscricoes_ate && <Linha rotulo={e.inscricoes_ate < hojeIso() ? 'Inscrições encerradas em' : 'Inscrições até'} valor={mostrarData(e.inscricoes_ate)} />}
              {e.link && <Botao titulo="Página do organizador" variante="secundario" aoTocar={() => void Linking.openURL(e.link!)} />}
            </Cartao>
            {e.descricao && <Texto>{e.descricao}</Texto>}
            {e.publicado && <DaFamilia e={e} />}
            {e.lista && <EventoEquipe e={e} lista={e.lista} />}
          </>
        )}
      </Consulta>
    </Pagina>
  );
}
