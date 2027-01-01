import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { useAcademia } from '@/dados/Academia';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { FormProduto } from '@/telas/FormProduto';
import { SemPermissao } from '@/ui/Estados';
import { Pagina } from '@/ui/Pagina';

export default function NovoProduto() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const { executar, executando } = useAcao();
  const [erro, setErro] = useState<string>();
  const base = `/a/${academia.id}/vendas/produtos`;
  if (!pode('loja.gerenciar')) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}` as Href)} />;
  return (
    <Pagina estreita titulo="Novo produto" texto="Depois você escolhe os tamanhos, as cores e a foto." voltarPara={base}>
      <FormProduto
        acao="Continuar"
        salvando={executando}
        erro={erro}
        aoSalvar={(d) => {
          let id = '';
          setErro(undefined);
          void executar(async () => void (id = await chamar<string>('salvar_produto', { p_academia: academia.id, p_produto: null, p: d })), { aoErro: setErro }).then((ok) => ok && router.replace(`${base}/${id}` as Href));
        }}
      />
    </Pagina>
  );
}
