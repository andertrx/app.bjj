import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { espaco } from '@/tema/tokens';
import { Cartao, Progresso, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { BotaoCheckin, type SituacaoCheckin } from '@/ui/BotaoCheckin';
import { Faixa } from '@/ui/Faixa';
import { useAviso } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';
import { adulto } from './demonstracao';

const META = 30;
const detalhes: Record<SituacaoCheckin, string> = {
  disponivel: 'Fundamentos, às 19h, com Tiago',
  qr: 'Kids, às 18:00.',
  enviando: 'Fundamentos, às 19h',
  pendente: 'Você pode guardar o celular',
  confirmado: 'Fundamentos, às 19h. Bom treino!',
  bloqueado: '',
};

export function Aluno() {
  const avisar = useAviso();
  const [situacao, setSituacao] = useState<SituacaoCheckin>('disponivel');
  const aulas = situacao === 'confirmado' ? 22 : 21;

  useEffect(() => {
    if (situacao !== 'enviando') return;
    const t = setTimeout(() => setSituacao('pendente'), 700);
    return () => clearTimeout(t);
  }, [situacao]);

  return (
    <View style={{ gap: espaco.md }}>
      <Texto variante="titulo" aria-level={2}>
        Boa noite, Rafael
      </Texto>
      <BotaoCheckin situacao={situacao} detalhe={detalhes[situacao]} aoTocar={() => setSituacao('enviando')} />
      {situacao === 'pendente' && (
        <Botao
          titulo="Simular confirmação do professor"
          variante="secundario"
          largo
          aoTocar={() => {
            setSituacao('confirmado');
            avisar({ texto: 'Presença confirmada. Mais uma aula na conta.' });
          }}
        />
      )}
      {situacao === 'confirmado' && <Botao titulo="Recomeçar demonstração" variante="secundario" largo aoTocar={() => setSituacao('disponivel')} />}

      <Cartao semPreenchimento>
        <View style={{ padding: espaco.lg, paddingBottom: espaco.md }}>
          <Texto variante="subtitulo" aria-level={3}>
            Faixa azul, 2 graus
          </Texto>
          <Texto variante="rotulo" cor="textoSuave">
            Desde março de 2026
          </Texto>
        </View>
        <Faixa desenho={adulto[1]} graus={2} progresso={aulas / META} altura={64} sangrada />
        <View style={{ padding: espaco.lg, gap: espaco.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: espaco.xs }}>
            <Texto variante="numeroGigante">{aulas}</Texto>
            <Texto cor="textoSuave">de {META} aulas</Texto>
          </View>
          <Progresso valor={aulas / META} rotulo="Aulas para o terceiro grau" />
          <Texto variante="rotulo" cor="textoSuave">
            Faltam {META - aulas} aulas para ficar apto ao 3º grau. Quem gradua é o professor.
          </Texto>
        </View>
      </Cartao>

      <Cartao>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md }}>
          <View style={{ flex: 1 }}>
            <Texto variante="destaque">Mensalidade de janeiro</Texto>
            <Texto variante="legenda" cor="textoSuave">
              Próximo vencimento em 10 de fevereiro
            </Texto>
          </View>
          <Selo titulo="Paga" tom="sucesso" />
        </View>
      </Cartao>
    </View>
  );
}
