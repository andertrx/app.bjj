import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { aplicar, aulaDaVez, useChamada, useFila } from '@/dados/chamada';
import { fimDaAula, type Aula } from '@/dados/turmas';
import { espaco } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { ClipboardList, QrCodeIcone } from '@/ui/icones';
import { Texto } from '@/ui/Texto';

function CartaoDaVez({ aula }: { aula: Aula }) {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const fila = useFila();
  // Já deixa a lista no aparelho: se a internet cair no tatame, a chamada abre.
  const { data } = useChamada(aula.id, pode('presenca.chamada'));
  const c = data && aplicar(data, fila[aula.id]);
  if (c?.chamada_encerrada) return null;
  const abriu = aula.pode_chamar || (data !== undefined && new Date(data.abre_em).getTime() <= Date.now());
  const esperando = c?.alunos.filter((a) => a.situacao === 'pendente').length ?? 0;
  const presentes = c?.alunos.filter((a) => a.situacao === 'confirmada').length ?? 0;
  const ir = (fim = '') => router.push(`/a/${academia.id}/chamada/${aula.id}${fim}` as Href);
  return (
    <Cartao>
      <View style={{ gap: espaco.xxs }}>
        <Texto variante="rotulo" cor="textoSuave">
          {aula.terminou ? 'Chamada ainda aberta' : 'Sua próxima aula'}
        </Texto>
        <Texto variante="subtitulo">
          {aula.turma}, {aula.hora} às {fimDaAula(aula)}
        </Texto>
        <Texto cor="textoSuave">
          {aula.unidade}.{c ? ` ${c.alunos.length} ${c.alunos.length === 1 ? 'aluno' : 'alunos'} na lista${esperando > 0 ? `, ${esperando} esperando confirmação` : ''}.` : ''}
        </Texto>
      </View>
      {!pode('presenca.chamada') ? null : abriu ? (
        <View style={{ gap: espaco.xs }}>
          <Botao titulo={presentes > 0 ? 'Continuar chamada' : 'Iniciar chamada'} icone={ClipboardList} largo aoTocar={() => ir()} />
          {!aula.terminou && <Botao titulo="Mostrar QR da aula" icone={QrCodeIcone} variante="secundario" largo aoTocar={() => ir('/qr')} />}
        </View>
      ) : (
        data && <Texto variante="rotulo">A chamada abre às {data.abre}.</Texto>
      )}
    </Cartao>
  );
}

export function AulaDaVez({ aulas }: { aulas: Aula[] }) {
  const aula = aulaDaVez(aulas, true);
  return aula ? <CartaoDaVez key={aula.id} aula={aula} /> : null;
}
