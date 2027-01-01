import { Minus, Plus } from '@/ui/icones';
import { useState } from 'react';
import { View } from 'react-native';

import { adulto, infantil } from '@/galeria/demonstracao';
import { Pagina, Secao } from '@/galeria/Pagina';
import { useTema } from '@/tema/Tema';
import { espaco, raio } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { BotaoIcone } from '@/ui/Botao';
import { Faixa, type DesenhoFaixa } from '@/ui/Faixa';
import { Filtro, Segmentado } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';

function Contador({ rotulo, valor, menos, mais }: { rotulo: string; valor: string; menos: () => void; mais: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.xs }}>
      <Texto variante="rotulo" style={{ flex: 1 }}>
        {rotulo}
      </Texto>
      <BotaoIcone icone={Minus} rotulo={`Diminuir ${rotulo.toLowerCase()}`} aoTocar={menos} />
      <Texto variante="subtitulo" role="status" centro style={{ minWidth: 56 }}>
        {valor}
      </Texto>
      <BotaoIcone icone={Plus} rotulo={`Aumentar ${rotulo.toLowerCase()}`} aoTocar={mais} />
    </View>
  );
}

const maiuscula = (s: string) => s[0].toUpperCase() + s.slice(1);

function Lista({ faixas }: { faixas: DesenhoFaixa[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.md }}>
      {faixas.map((f, i) => (
        <View key={f.nome} style={{ flexGrow: 1, flexBasis: 280, gap: espaco.xs }}>
          <Faixa desenho={f} graus={Math.min((i % 4) + 1, f.grausMaximo)} />
          <Texto variante="rotulo">{maiuscula(f.nome)}</Texto>
        </View>
      ))}
    </View>
  );
}

export default function Faixas() {
  const { cores } = useTema();
  const [trilha, setTrilha] = useState<'adulto' | 'infantil'>('adulto');
  const [indice, setIndice] = useState(1);
  const [graus, setGraus] = useState(2);
  const [progresso, setProgresso] = useState(0.5);
  const faixas = trilha === 'adulto' ? adulto : infantil;
  const atual = faixas[indice];
  const g = Math.min(graus, atual.grausMaximo);
  const completa = g === atual.grausMaximo;

  return (
    <Pagina titulo="Faixas" texto="Cores, listras, ponteira e quantidade de graus virão do cadastro de cada academia. Estes desenhos são de demonstração e precisam ser conferidos com a federação.">
      <Secao titulo="Experimente" texto="O próximo grau vai se preenchendo de baixo para cima conforme o aluno treina.">
        <Cartao semPreenchimento>
          <View style={{ paddingVertical: espaco.xl, backgroundColor: cores.fundo }}>
            <Faixa desenho={atual} graus={g} progresso={completa ? undefined : progresso} altura={84} sangrada />
          </View>
          <View style={{ padding: espaco.lg, gap: espaco.md }}>
            <Segmentado
              rotulo="Trilha"
              valor={trilha}
              aoMudar={(t) => {
                setTrilha(t);
                setIndice(1);
              }}
              opcoes={[
                { valor: 'adulto', titulo: 'Adulto' },
                { valor: 'infantil', titulo: 'Infantil' },
              ]}
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
              {faixas.map((f, i) => (
                <Filtro key={f.nome} titulo={maiuscula(f.nome)} ativo={i === indice} aoMudar={() => setIndice(i)} />
              ))}
            </View>
            <View style={{ borderRadius: raio.md, gap: espaco.xxs }}>
              <Contador rotulo="Graus" valor={`${g}`} menos={() => setGraus(Math.max(0, g - 1))} mais={() => setGraus(Math.min(atual.grausMaximo, g + 1))} />
              <Contador
                rotulo="Progresso"
                valor={completa ? '–' : `${Math.round(progresso * 100)}%`}
                menos={() => setProgresso(Math.max(0, +(progresso - 0.1).toFixed(1)))}
                mais={() => setProgresso(Math.min(1, +(progresso + 0.1).toFixed(1)))}
              />
            </View>
            {completa && <Texto cor="textoSuave">Todos os graus conquistados. O próximo passo é a troca de faixa.</Texto>}
          </View>
        </Cartao>
      </Secao>
      <Secao titulo="Adulto">
        <Lista faixas={adulto} />
      </Secao>
      <Secao titulo="Infantil">
        <Lista faixas={infantil} />
      </Secao>
    </Pagina>
  );
}
