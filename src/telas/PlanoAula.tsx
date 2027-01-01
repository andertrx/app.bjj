import { useState } from 'react';

import { usePlanoAula, type PlanoAula as Plano } from '@/dados/graduacao';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { mostrarData } from '@/dados/validar';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { Secao } from '@/ui/Pagina';
import { Texto } from '@/ui/Texto';

function Formulario({ aula, inicial, comecou }: { aula: string; inicial: Plano; comecou: boolean }) {
  const { executar, executando } = useAcao();
  const [plano, setPlano] = useState(inicial.plano ?? '');
  const [resumo, setResumo] = useState(inicial.resumo ?? '');
  const mudou = plano.trim() !== (inicial.plano ?? '') || resumo.trim() !== (inicial.resumo ?? '');
  return (
    <Cartao>
      {inicial.anterior && (
        <Texto variante="rotulo" cor="textoSuave">
          Na aula de {mostrarData(inicial.anterior.data)}: {inicial.anterior.resumo}
        </Texto>
      )}
      <Campo rotulo="Plano" valor={plano} aoMudar={setPlano} multiline maxLength={4000} placeholder="Aquecimento, posições e tempo de treino" />
      {(comecou || resumo !== '') && <Campo rotulo="Resumo do que foi feito" valor={resumo} aoMudar={setResumo} multiline maxLength={4000} />}
      {mudou && <Botao titulo="Salvar plano e resumo" carregando={executando} aoTocar={() => void executar(() => chamar('salvar_plano_aula', { p_aula: aula, p_plano: plano, p_resumo: resumo }), { sucesso: 'Aula atualizada.' })} />}
      {!mudou && inicial.por && (
        <Texto variante="legenda" cor="textoSuave">
          Salvo por {inicial.por}
        </Texto>
      )}
    </Cartao>
  );
}

export function PlanoAula({ aula, comecou }: { aula: string; comecou: boolean }) {
  const plano = usePlanoAula(aula);
  return (
    <Secao titulo="Plano da aula" texto="Só a equipe vê.">
      <Consulta consulta={plano} linhas={1}>
        {(p) => <Formulario aula={aula} inicial={p} comecou={comecou} />}
      </Consulta>
    </Secao>
  );
}
