import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { useAcademia } from '@/dados/Academia';
import { nomeMensagem, useMensagensInteressados, type CodigoMensagem, type Mensagens } from '@/dados/interessados';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { Pagina } from '@/ui/Pagina';
import { Texto } from '@/ui/Texto';

function Formulario({ inicial }: { inicial: Mensagens }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [m, setM] = useState(inicial);
  const [erro, setErro] = useState<string>();
  const salvar = () => {
    setErro(undefined);
    void executar(() => chamar('salvar_mensagens_interessados', { p_academia: academia.id, p: m }), { sucesso: 'Mensagens salvas.', aoErro: setErro });
  };
  return (
    <>
      {(Object.keys(nomeMensagem) as CodigoMensagem[]).map((c) => (
        <Campo key={c} rotulo={nomeMensagem[c]} valor={m[c]} aoMudar={(v) => setM({ ...m, [c]: v })} maxLength={600} multiline linhas={6} />
      ))}
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <Botao titulo="Salvar mensagens" largo carregando={executando} aoTocar={salvar} />
    </>
  );
}

export default function MensagensParaInteressados() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const consulta = useMensagensInteressados(academia.id, pode('academia.editar'));
  const voltar = `/a/${academia.id}/ajustes`;
  if (!pode('academia.editar')) return <SemPermissao voltar={() => router.replace(voltar as Href)} />;
  return (
    <Pagina estreita titulo="Mensagens para interessados" texto="Dá para mudar antes de cada envio. Use {nome}, {academia} e, no lembrete, {quando}. Vazio, volta o texto original." voltarPara={voltar}>
      <Consulta consulta={consulta}>{(m) => <Formulario key={JSON.stringify(m)} inicial={m} />}</Consulta>
    </Pagina>
  );
}
