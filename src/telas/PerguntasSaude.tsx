import { View } from 'react-native';

import { espaco } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { Campo } from '@/ui/Campo';
import { Segmentado } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';

export type RespostasSaude = { respostas: Record<number, boolean>; observacao: string; alerta: string };
export const saudeVazia: RespostasSaude = { respostas: {}, observacao: '', alerta: '' };
export const respondeuTudo = (d: RespostasSaude, perguntas: string[]) => perguntas.every((_, i) => d.respostas[i] !== undefined);
export const enviarSaude = (d: RespostasSaude, perguntas: string[]) => ({ respostas: perguntas.map((_, i) => d.respostas[i]), observacao: d.observacao, alerta: d.alerta });

export function PerguntasSaude({ perguntas, dados, aoMudar, mostrarErros }: { perguntas: string[]; dados: RespostasSaude; aoMudar: (d: RespostasSaude) => void; mostrarErros: boolean }) {
  const algumSim = Object.values(dados.respostas).some(Boolean);
  return (
    <>
      {perguntas.map((p, i) => (
        <Cartao key={p}>
          <Texto>{p}</Texto>
          <Segmentado
            rotulo={p}
            valor={dados.respostas[i] === undefined ? '' : dados.respostas[i] ? 'sim' : 'nao'}
            opcoes={[
              { valor: 'nao', titulo: 'Não' },
              { valor: 'sim', titulo: 'Sim' },
            ]}
            aoMudar={(v) => aoMudar({ ...dados, respostas: { ...dados.respostas, [i]: v === 'sim' } })}
          />
          {mostrarErros && dados.respostas[i] === undefined && (
            <Texto variante="legenda" cor="perigo" role="alert">
              Responda esta pergunta.
            </Texto>
          )}
        </Cartao>
      ))}
      {algumSim && (
        <Cartao>
          <Texto>Como houve um “Sim”, converse com um médico antes de começar a treinar. A academia pode pedir um atestado.</Texto>
        </Cartao>
      )}
      <View style={{ gap: espaco.md }}>
        <Campo rotulo="Quer explicar algo? (opcional)" valor={dados.observacao} aoMudar={(observacao) => aoMudar({ ...dados, observacao })} maxLength={500} multiline ajuda="Só lê quem o dono da academia autorizar." />
        <Campo rotulo="Aviso para o professor (opcional)" valor={dados.alerta} aoMudar={(alerta) => aoMudar({ ...dados, alerta })} maxLength={120} placeholder="Ex.: asma, bombinha na mochila" ajuda="Esta frase aparece para os professores das turmas. Deixe vazio se não quiser." />
      </View>
    </>
  );
}
