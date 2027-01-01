import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { contar, useCatalogo, type Catalogo } from '@/dados/loja';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { espaco } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { Pagina } from '@/ui/Pagina';
import { Filtro, Interruptor } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';

function Formulario({ d }: { d: Catalogo }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [aberta, setAberta] = useState(d.aberta);
  const [prazo, setPrazo] = useState(d.prazo_dias);
  const [aviso, setAviso] = useState(d.aviso ?? '');
  return (
    <>
      <Cartao>
        <Interruptor titulo="Vender pelo app" descricao="Alunos e famílias veem a loja e fazem pedidos" ligado={aberta} aoMudar={setAberta} />
      </Cartao>
      {aberta && d.produtos.every((p) => !p.ativo || p.variacoes.length === 0) && <Texto cor="textoSuave">Ainda não há produtos à venda. Cadastre para a loja não abrir vazia.</Texto>}
      <View style={{ gap: espaco.xs }}>
        <Texto variante="rotulo">Prazo para pagar o pedido</Texto>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
          {[...new Set([1, 2, 3, 5, 7, d.prazo_dias])].sort((a, b) => a - b).map((n) => (
            <Filtro key={n} titulo={contar(n, 'dia', 'dias')} ativo={n === prazo} aoMudar={() => setPrazo(n)} />
          ))}
        </View>
        <Texto variante="legenda" cor="textoSuave">
          As peças ficam guardadas até lá. Três dias depois do prazo, sem pagamento, o pedido se cancela e elas voltam à venda. A folga é para dar tempo de um boleto aparecer.
        </Texto>
      </View>
      <Campo rotulo="Recado da loja (opcional)" valor={aviso} aoMudar={setAviso} maxLength={300} multiline placeholder="Ex.: retirada de segunda a sexta, das 16h às 21h" />
      <Botao titulo="Salvar" largo carregando={executando} aoTocar={() => void executar(() => chamar('salvar_loja', { p_academia: academia.id, p_aberta: aberta, p_prazo: prazo, p_aviso: aviso }), { sucesso: 'Loja salva.' })} />
    </>
  );
}

export default function AjustesLoja() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const catalogo = useCatalogo(academia.id, pode('loja.gerenciar'));
  if (!pode('loja.gerenciar')) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}` as Href)} />;
  return (
    <Pagina estreita titulo="Loja" voltarPara={`/a/${academia.id}/ajustes`}>
      <Consulta consulta={catalogo}>{(d) => <Formulario d={d} />}</Consulta>
    </Pagina>
  );
}
