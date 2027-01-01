import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { useAcademia } from '@/dados/Academia';
import { nomeModelo, useAjustesRetencao, type AjustesRetencao, type CodigoModelo } from '@/dados/retencao';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { Pagina, Secao } from '@/ui/Pagina';
import { Interruptor, Segmentado } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';

function Formulario({ inicial }: { inicial: AjustesRetencao }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [r, setR] = useState(inicial);
  const [erro, setErro] = useState<string>();
  const codigos = Object.keys(nomeModelo) as CodigoModelo[];
  const salvar = () => {
    if (codigos.some((c) => r.modelos[c].trim() !== '' && r.modelos[c].trim().length < 10)) return setErro('Cada mensagem precisa ter ao menos 10 letras. Para voltar ao texto original, deixe vazio.');
    setErro(undefined);
    void executar(() => chamar('salvar_ajustes_retencao', { p_academia: academia.id, p: r }), { sucesso: 'Ajustes salvos.', aoErro: setErro });
  };
  return (
    <>
      <Secao titulo="Dias sem treinar" texto="A partir daí o aluno entra na lista. Recesso da academia não conta.">
        <Segmentado rotulo="Dias sem treinar" opcoes={[7, 10, 15, 21, 30].map((n) => ({ valor: `${n}`, titulo: `${n}` }))} valor={`${r.dias_sem_treino}`} aoMudar={(v) => setR({ ...r, dias_sem_treino: Number(v) })} />
      </Secao>
      <Cartao>
        <Interruptor titulo="Avisar queda de frequência" descricao="Quando os treinos de 4 semanas caem à metade das 4 anteriores" ligado={r.avisa_queda} aoMudar={(avisa_queda) => setR({ ...r, avisa_queda })} />
      </Cartao>
      <Secao titulo="Mensagens prontas" texto="Dá para mudar o texto antes de cada envio. Use {nome} para quem recebe, {aluno} para o aluno e {academia} para o nome da academia. Vazio, volta o texto original.">
        {codigos.map((c) => (
          <Campo key={c} rotulo={nomeModelo[c]} valor={r.modelos[c]} aoMudar={(v) => setR({ ...r, modelos: { ...r.modelos, [c]: v } })} maxLength={600} multiline linhas={7} />
        ))}
      </Secao>
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <Botao titulo="Salvar ajustes" largo carregando={executando} aoTocar={salvar} />
    </>
  );
}

export default function AjustesDaRetencao() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const ajustes = useAjustesRetencao(academia.id, pode('academia.editar'));
  const voltar = `/a/${academia.id}/ajustes`;
  if (!pode('academia.editar')) return <SemPermissao voltar={() => router.replace(voltar as Href)} />;
  return (
    <Pagina estreita titulo="Alunos em risco" texto="Quando avisar e o que escrever." voltarPara={voltar}>
      <Consulta consulta={ajustes}>{(a) => <Formulario key={JSON.stringify(a)} inicial={a} />}</Consulta>
    </Pagina>
  );
}
