import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { DIAS } from '@/dados/horarios';
import { usePresencasDoDia } from '@/dados/presenca';
import { diaDaSemana, hojeIso, mostrarData, somarDias } from '@/dados/validar';
import { espaco } from '@/tema/tokens';
import { Avatar, Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao, BotaoIcone } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { Mensagem, SemPermissao } from '@/ui/Estados';
import { CalendarX, ChevronLeft, ChevronRight } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Texto } from '@/ui/Texto';

export default function PresencasDoDia() {
  const router = useRouter();
  const { academia, pode, veAlunos } = useAcademia();
  const { dia: pedido } = useLocalSearchParams<{ dia?: string }>();
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(pedido ?? '') ? pedido! : hojeIso();
  const consulta = usePresencasDoDia(academia.id, dia, pode('presenca.chamada'));
  const base = `/a/${academia.id}`;
  if (!pode('presenca.chamada')) return <SemPermissao voltar={() => router.replace(base as Href)} />;
  const ir = (d: string) => router.setParams({ dia: d });
  return (
    <Pagina titulo="Presenças do dia" voltarPara={base}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <BotaoIcone icone={ChevronLeft} rotulo="Dia anterior" aoTocar={() => ir(somarDias(dia, -1))} />
        <Texto variante="destaque" centro role="status" style={{ flex: 1 }}>
          {dia === hojeIso() ? 'Hoje' : DIAS[diaDaSemana(dia)]}, {mostrarData(dia)}
        </Texto>
        {dia < hojeIso() ? <BotaoIcone icone={ChevronRight} rotulo="Próximo dia" aoTocar={() => ir(somarDias(dia, 1))} /> : <View style={{ width: 44 }} />}
      </View>
      <Consulta consulta={consulta}>
        {(aulas) =>
          aulas.length === 0 ? (
            <Mensagem icone={CalendarX} titulo="Nenhuma aula neste dia" texto="Use as setas para ver outro dia." />
          ) : (
            aulas.map((a) => {
              const presentes = a.alunos.filter((x) => x.situacao === 'confirmada').length;
              return (
                <Secao key={a.aula} titulo={`${a.hora} ${a.turma}`} texto={`${presentes} ${presentes === 1 ? 'presente' : 'presentes'}. ${a.encerrada ? 'Chamada encerrada' : 'Chamada aberta'}.`}>
                  {a.alunos.length > 0 && (
                    <Cartao semPreenchimento>
                      {a.alunos.map((x, i) => (
                        <Item
                          key={x.id}
                          titulo={x.nome}
                          detalhe={x.atrasado ? 'Chegou com atraso' : undefined}
                          inicio={<Avatar nome={x.nome} />}
                          fim={x.situacao === 'pendente' ? <Selo titulo="Esperando" tom="alerta" /> : undefined}
                          aoTocar={veAlunos ? () => router.push(`${base}/alunos/${x.id}` as Href) : undefined}
                          ultimo={i === a.alunos.length - 1}
                        />
                      ))}
                    </Cartao>
                  )}
                  <View style={{ gap: espaco.xs, alignItems: 'flex-start' }}>
                    <Botao titulo="Abrir chamada" rotulo={`Abrir chamada de ${a.turma}, ${a.hora}`} variante="secundario" aoTocar={() => router.push(`${base}/chamada/${a.aula}` as Href)} />
                  </View>
                </Secao>
              );
            })
          )
        }
      </Consulta>
    </Pagina>
  );
}
