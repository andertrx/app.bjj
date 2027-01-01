import { HeartPulse, Play, UserPlus } from '@/ui/icones';
import { useState } from 'react';
import { View } from 'react-native';

import { useTema } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Avatar, Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { descreverFaixa, Faixa } from '@/ui/Faixa';
import { Folha, useAviso } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';
import { alunos, type AlunoDemo } from './demonstracao';

type Etapa = 'inicio' | 'chamada' | 'encerrada';
const FIZERAM_CHECKIN = ['1', '2', '3', '4'];

const plural = (n: number, um: string, varios = `${um}s`) => `${n} ${n === 1 ? um : varios}`;

export function Professor() {
  const { cores } = useTema();
  const avisar = useAviso();
  const [etapa, setEtapa] = useState<Etapa>('inicio');
  const [presentes, setPresentes] = useState<string[]>([]);
  const [ficha, setFicha] = useState<AlunoDemo | null>(null);
  const [fichaAberta, setFichaAberta] = useState(false);
  const [incluir, setIncluir] = useState(false);

  const pendentes = FIZERAM_CHECKIN.filter((id) => !presentes.includes(id));
  const ausentes = alunos.filter((a) => !presentes.includes(a.id) && !pendentes.includes(a.id));
  const confirmar = (ids: string[], texto: string) => {
    const antes = presentes;
    setPresentes([...presentes, ...ids]);
    avisar({ texto, desfazer: () => setPresentes(antes) });
  };

  if (etapa !== 'chamada')
    return (
      <Cartao>
        <Texto variante="rotulo" cor="textoSuave">
          {etapa === 'inicio' ? 'Próxima aula, em 8 minutos' : 'Chamada encerrada'}
        </Texto>
        <View>
          <Texto variante="numeroGigante">19h00</Texto>
          <Texto variante="subtitulo" aria-level={2}>
            Fundamentos
          </Texto>
          <Texto cor="textoSuave">
            {etapa === 'inicio' ? `Tatame 1. ${FIZERAM_CHECKIN.length} alunos já fizeram check-in.` : `${plural(presentes.length, 'presença registrada', 'presenças registradas')}.`}
          </Texto>
        </View>
        {etapa === 'inicio' ? (
          <Botao titulo="Iniciar chamada" icone={Play} largo aoTocar={() => setEtapa('chamada')} />
        ) : (
          <Botao
            titulo="Recomeçar demonstração"
            variante="secundario"
            largo
            aoTocar={() => {
              setPresentes([]);
              setEtapa('inicio');
            }}
          />
        )}
      </Cartao>
    );

  const linha = (a: AlunoDemo, i: number, total: number) => (
    <Item
      key={a.id}
      titulo={a.nome}
      detalhe={descreverFaixa(a.faixa, a.graus)}
      inicio={<Avatar nome={a.nome} corFaixa={a.faixa.cor} />}
      fim={a.alerta ? <Selo titulo="Saúde" tom="alerta" icone={HeartPulse} /> : undefined}
      aoTocar={() => {
        setFicha(a);
        setFichaAberta(true);
      }}
      ultimo={i === total - 1}
    />
  );
  const listaPendentes = alunos.filter((a) => pendentes.includes(a.id));
  const listaPresentes = alunos.filter((a) => presentes.includes(a.id));

  return (
    <View style={{ gap: espaco.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
        <View style={{ flex: 1 }}>
          <Texto variante="subtitulo" aria-level={2}>
            Fundamentos, 19h
          </Texto>
          <Texto variante="rotulo" cor="textoSuave">
            {plural(presentes.length, 'presente')}, {pendentes.length} a confirmar
          </Texto>
        </View>
        <Botao titulo="Incluir" icone={UserPlus} variante="secundario" aoTocar={() => setIncluir(true)} />
      </View>

      {listaPendentes.length > 0 && (
        <Cartao semPreenchimento>
          <View style={{ padding: espaco.md, borderBottomWidth: 1, borderColor: cores.borda }}>
            <Botao titulo={`Confirmar todos (${listaPendentes.length})`} largo aoTocar={() => confirmar(pendentes, `${plural(pendentes.length, 'presença confirmada', 'presenças confirmadas')}.`)} />
          </View>
          {listaPendentes.map((a, i) => linha(a, i, listaPendentes.length))}
        </Cartao>
      )}
      {listaPresentes.length > 0 && (
        <Cartao semPreenchimento>
          <View style={{ padding: espaco.md, borderBottomWidth: 1, borderColor: cores.borda }}>
            <Selo titulo={plural(listaPresentes.length, 'presente')} tom="sucesso" />
          </View>
          {listaPresentes.map((a, i) => linha(a, i, listaPresentes.length))}
        </Cartao>
      )}

      <Botao titulo="Encerrar chamada" variante={pendentes.length ? 'secundario' : 'primario'} desativado={pendentes.length > 0} largo aoTocar={() => setEtapa('encerrada')} />
      {pendentes.length > 0 && (
        <Texto variante="legenda" cor="textoSuave" centro>
          Confirme os check-ins para encerrar.
        </Texto>
      )}

      <Folha aberta={incluir} titulo="Incluir quem esqueceu" aoFechar={() => setIncluir(false)}>
        {ausentes.length === 0 ? (
          <Texto cor="textoSuave">Todos os alunos da turma já estão na chamada.</Texto>
        ) : (
          <View style={{ marginHorizontal: -espaco.lg }}>
            {ausentes.map((a, i) => (
              <Item
                key={a.id}
                titulo={a.nome}
                detalhe={descreverFaixa(a.faixa, a.graus)}
                inicio={<Avatar nome={a.nome} corFaixa={a.faixa.cor} />}
                ultimo={i === ausentes.length - 1}
                aoTocar={() => {
                  setIncluir(false);
                  confirmar([a.id], `${a.nome} entrou na chamada.`);
                }}
              />
            ))}
          </View>
        )}
      </Folha>

      <Folha aberta={fichaAberta} titulo={ficha?.nome ?? ''} aoFechar={() => setFichaAberta(false)}>
        {ficha && (
          <>
            <View style={{ marginHorizontal: -espaco.lg }}>
              <Faixa desenho={ficha.faixa} graus={ficha.graus} altura={56} sangrada />
            </View>
            <View>
              <Texto variante="destaque">{descreverFaixa(ficha.faixa, ficha.graus)}</Texto>
              <Texto cor="textoSuave">{ficha.frequencia}</Texto>
            </View>
            {ficha.alerta && <Selo titulo={ficha.alerta} tom="alerta" icone={HeartPulse} />}
            {pendentes.includes(ficha.id) && (
              <Botao
                titulo="Confirmar presença"
                largo
                aoTocar={() => {
                  confirmar([ficha.id], `Presença de ${ficha.nome} confirmada.`);
                  setFichaAberta(false);
                }}
              />
            )}
          </>
        )}
      </Folha>
    </View>
  );
}
