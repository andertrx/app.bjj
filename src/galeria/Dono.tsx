import { useState } from 'react';
import { View } from 'react-native';

import { espaco } from '@/tema/tokens';
import { Avatar, Indicador, Item } from '@/ui/Basicos';
import { Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';
import { alunos } from './demonstracao';

type Numero = { titulo: string; valor: string; detalhe?: string; tom?: 'alerta' | 'perigo' | 'sucesso'; linhas: [id: string, detalhe: string][] };

// Números pequenos de propósito: cada um bate com a lista que abre.
const numeros: Numero[] = [
  { titulo: 'Recebido no mês', valor: 'R$ 540', detalhe: '3 mensalidades', tom: 'sucesso', linhas: [['1', 'R$ 180 por Pix'], ['2', 'R$ 180 no cartão'], ['5', 'R$ 180 em dinheiro']] },
  { titulo: 'A receber', valor: 'R$ 360', detalhe: 'Até o dia 31', linhas: [['3', 'R$ 180, vence dia 10'], ['4', 'R$ 180, vence dia 15']] },
  { titulo: 'Em atraso', valor: 'R$ 180', detalhe: '1 aluno', tom: 'perigo', linhas: [['6', 'R$ 180, venceu há 6 dias']] },
  { titulo: 'Alunos ativos', valor: '6', linhas: alunos.map((a) => [a.id, a.frequencia]) },
  { titulo: 'Presenças hoje', valor: '4', linhas: [['1', 'Fundamentos, 19h'], ['2', 'Fundamentos, 19h'], ['3', 'Fundamentos, 19h'], ['4', 'Fundamentos, 19h']] },
  { titulo: 'Em risco', valor: '1', detalhe: 'Sem treinar há 12 dias', tom: 'alerta', linhas: [['6', 'Último treino há 12 dias']] },
  { titulo: 'Aptos a graduar', valor: '1', linhas: [['5', 'Cumpriu as exigências para a troca de faixa']] },
];

export function Dono() {
  const [aberto, setAberto] = useState<Numero | null>(null);
  const [visivel, setVisivel] = useState(false);
  return (
    <View style={{ gap: espaco.md }}>
      <View>
        <Texto variante="titulo" aria-level={2}>
          Janeiro
        </Texto>
        <Texto cor="textoSuave">Toque em um número para ver quem está por trás dele.</Texto>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
        {numeros.map((n) => (
          <Indicador key={n.titulo} titulo={n.titulo} valor={n.valor} detalhe={n.detalhe} tom={n.tom} aoTocar={() => {
              setAberto(n);
              setVisivel(true);
            }} />
        ))}
      </View>
      <Folha aberta={visivel} titulo={aberto ? `${aberto.titulo}: ${aberto.valor}` : ''} aoFechar={() => setVisivel(false)}>
        <View style={{ marginHorizontal: -espaco.lg }}>
          {aberto?.linhas.map(([id, detalhe], i) => {
            const a = alunos.find((x) => x.id === id)!;
            return <Item key={id} titulo={a.nome} detalhe={detalhe} inicio={<Avatar nome={a.nome} corFaixa={a.faixa.cor} />} ultimo={i === aberto.linhas.length - 1} />;
          })}
        </View>
      </Folha>
    </View>
  );
}
