import { Check, Clock, Lock, ScanLine } from '@/ui/icones';
import { ActivityIndicator, View } from 'react-native';

import { useTema } from '@/tema/Tema';
import { espaco, raio, type Cores } from '@/tema/tokens';
import { Texto } from './Texto';
import { Toque } from './Toque';

export type SituacaoCheckin = 'disponivel' | 'qr' | 'enviando' | 'pendente' | 'confirmado' | 'bloqueado';

const aparencia: Record<SituacaoCheckin, { titulo: string; fundo: keyof Cores; texto: keyof Cores; icone?: typeof Check }> = {
  disponivel: { titulo: 'Fazer check-in', fundo: 'destaque', texto: 'sobreDestaque', icone: ScanLine },
  qr: { titulo: 'Ler o QR da aula', fundo: 'destaque', texto: 'sobreDestaque', icone: ScanLine },
  enviando: { titulo: 'Enviando…', fundo: 'destaque', texto: 'sobreDestaque' },
  pendente: { titulo: 'Aguardando o professor', fundo: 'alertaFundo', texto: 'alerta', icone: Clock },
  confirmado: { titulo: 'Presença confirmada', fundo: 'sucessoFundo', texto: 'sucesso', icone: Check },
  bloqueado: { titulo: 'Check-in indisponível', fundo: 'elevado', texto: 'texto', icone: Lock },
};

/** Ação principal do aluno. Quando não pode, já diz o motivo. */
export function BotaoCheckin({ situacao, detalhe, aoTocar }: { situacao: SituacaoCheckin; detalhe: string; aoTocar: () => void }) {
  const { cores } = useTema();
  const { titulo, fundo, texto, icone: Icone } = aparencia[situacao];
  const ativo = situacao === 'disponivel' || situacao === 'qr';
  return (
    <Toque
      vibrar
      onPress={aoTocar}
      disabled={!ativo}
      aria-disabled={!ativo}
      aria-busy={situacao === 'enviando'}
      aria-label={`${titulo}. ${detalhe}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.md, minHeight: 96, padding: espaco.lg, borderRadius: raio.lg, backgroundColor: cores[fundo] }}>
      <View style={{ width: 40, alignItems: 'center' }}>
        {Icone ? <Icone size={36} color={cores[texto]} strokeWidth={2} /> : <ActivityIndicator color={cores[texto]} />}
      </View>
      <View style={{ flex: 1 }}>
        <Texto variante="subtitulo" cor={texto} role="none">
          {titulo}
        </Texto>
        <Texto variante="rotulo" cor={texto}>
          {detalhe}
        </Texto>
      </View>
    </Toque>
  );
}
