import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { useRegrasPresenca, type RegrasPresenca } from '@/dados/presenca';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { Cartao, Item } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { Pagina, Secao } from '@/ui/Pagina';
import { Interruptor, Segmentado } from '@/ui/Selecao';

const minutos = (l: number[]) => l.map((n) => ({ valor: `${n}`, titulo: n === 0 ? 'Nenhuma' : n < 60 ? `${n} min` : `${n / 60} h` }));
const confirmacoes: { valor: RegrasPresenca['confirmacao']; titulo: string; detalhe: string }[] = [
  { valor: 'professor', titulo: 'O professor confirma', detalhe: 'Todo check-in espera a chamada' },
  { valor: 'qr', titulo: 'O QR confirma', detalhe: 'Quem lê o QR da aula já entra como presente. Pelo botão, espera o professor' },
  { valor: 'sempre', titulo: 'Confirmar sozinho', detalhe: 'Qualquer check-in vale como presença, até de quem não está na academia' },
];

function Formulario({ inicial }: { inicial: RegrasPresenca }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [r, setR] = useState(inicial);
  const mudar = (x: Partial<RegrasPresenca>) => setR({ ...r, ...x });
  return (
    <>
      <Secao titulo="Quem confirma a presença" texto="Só presença confirmada conta para a graduação.">
        <View role="radiogroup" aria-label="Quem confirma a presença">
          <Cartao semPreenchimento>
            {confirmacoes.map((c, i) => (
              <Item key={c.valor} titulo={c.titulo} detalhe={c.detalhe} marcado={r.confirmacao === c.valor} aoTocar={() => mudar({ confirmacao: c.valor })} ultimo={i === confirmacoes.length - 1} />
            ))}
          </Cartao>
        </View>
      </Secao>
      <Secao titulo="O check-in abre antes da aula">
        <Segmentado rotulo="O check-in abre antes da aula" opcoes={minutos([15, 30, 60, 120])} valor={`${r.abre_min}`} aoMudar={(v) => mudar({ abre_min: Number(v) })} />
      </Secao>
      <Secao titulo="Tolerância de atraso" texto="Depois dela, o check-in fica marcado como atraso.">
        <Segmentado rotulo="Tolerância de atraso" opcoes={minutos([0, 10, 15, 30])} valor={`${r.atraso_min}`} aoMudar={(v) => mudar({ atraso_min: Number(v) })} />
      </Secao>
      <Cartao>
        <Interruptor titulo="Bloquear depois da tolerância" descricao="O aluno atrasado precisa falar com o professor, que inclui pela chamada" ligado={r.atraso_bloqueia} aoMudar={(v) => mudar({ atraso_bloqueia: v })} />
        <Interruptor titulo="Exigir o QR da aula" descricao="O check-in só acontece com a leitura do código na academia" ligado={r.exige_qr} aoMudar={(v) => mudar({ exige_qr: v })} />
      </Cartao>
      <Botao titulo="Salvar regras" largo carregando={executando} aoTocar={() => void executar(() => chamar('salvar_regras_presenca', { p_academia: academia.id, p_regras: r }), { sucesso: 'Regras salvas.' })} />
    </>
  );
}

export default function AjustesPresenca() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const regras = useRegrasPresenca(academia.id);
  const voltar = `/a/${academia.id}/ajustes`;
  if (!pode('academia.editar')) return <SemPermissao voltar={() => router.replace(voltar as Href)} />;
  return (
    <Pagina estreita titulo="Presença" texto="O limite de treinos por semana fica na ficha de cada aluno." voltarPara={voltar}>
      <Consulta consulta={regras}>{(r) => <Formulario inicial={r} />}</Consulta>
    </Pagina>
  );
}
