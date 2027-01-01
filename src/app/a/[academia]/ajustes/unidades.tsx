import { useState } from 'react';

import { useAcademia } from '@/dados/Academia';
import { useUnidades, type Unidade } from '@/dados/consultas';
import { supabase } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { useTema } from '@/tema/Tema';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { MapPin, Plus } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';
import { Folha } from '@/ui/Sobreposicao';

const gravar = async (id: string, campos: Partial<Unidade>) => {
  const { error } = await supabase.from('unidades').update(campos).eq('id', id);
  if (error) throw error;
};

function Ficha({ unidade, unica, aoFechar }: { unidade: Unidade | null; unica: boolean; aoFechar: () => void }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [nome, setNome] = useState(unidade?.nome ?? '');
  const [endereco, setEndereco] = useState(unidade?.endereco ?? '');
  const [erro, setErro] = useState<string>();

  const salvar = async () => {
    if (nome.trim().length < 2) return setErro('Informe o nome da unidade.');
    const campos = { nome: nome.trim(), endereco: endereco.trim() || null };
    const ok = await executar(
      async () => {
        if (unidade) return gravar(unidade.id, campos);
        const { error } = await supabase.from('unidades').insert({ ...campos, academia_id: academia.id });
        if (error) throw error;
      },
      { sucesso: unidade ? 'Unidade atualizada.' : 'Unidade criada.', aoErro: setErro },
    );
    if (ok) aoFechar();
  };
  return (
    <>
      <Campo rotulo="Nome" valor={nome} aoMudar={setNome} maxLength={80} erro={erro} />
      <Campo rotulo="Endereço" valor={endereco} aoMudar={setEndereco} maxLength={200} placeholder="Rua, número e bairro" />
      <Botao titulo="Salvar" largo carregando={executando} aoTocar={() => void salvar()} />
      {unidade && !(unidade.ativa && unica) && (
        <Botao
          titulo={unidade.ativa ? 'Desativar unidade' : 'Reativar unidade'}
          variante="secundario"
          largo
          aoTocar={() =>
            void executar(() => gravar(unidade.id, { ativa: !unidade.ativa }), {
              sucesso: unidade.ativa ? 'Unidade desativada.' : 'Unidade reativada.',
              desfazer: () => gravar(unidade.id, { ativa: unidade.ativa }),
            }).then((ok) => ok && aoFechar())
          }
        />
      )}
    </>
  );
}

export default function Unidades() {
  const { cores } = useTema();
  const { academia, pode } = useAcademia();
  const unidades = useUnidades(academia.id);
  const [aberta, setAberta] = useState<Unidade | null>(null);
  const [visivel, setVisivel] = useState(false);
  // Muda a cada abertura, para o formulário começar sempre com os dados atuais.
  const [vez, setVez] = useState(0);
  const edita = pode('unidades.gerenciar');
  const abrir = (u: Unidade | null) => {
    setAberta(u);
    setVez(vez + 1);
    setVisivel(true);
  };
  return (
    <Pagina titulo="Unidades" voltarPara={`/a/${academia.id}/ajustes`} acao={edita ? <Botao titulo="Nova unidade" icone={Plus} aoTocar={() => abrir(null)} /> : undefined}>
      <Cartao semPreenchimento>
        <Consulta consulta={unidades}>
          {(lista) =>
            lista.map((u, i) => (
              <Item
                key={u.id}
                titulo={u.nome}
                detalhe={u.endereco ?? 'Endereço ainda não informado'}
                inicio={<MapPin size={22} color={cores.textoSuave} />}
                fim={u.ativa ? undefined : <Selo titulo="Desativada" />}
                aoTocar={edita ? () => abrir(u) : undefined}
                ultimo={i === lista.length - 1}
              />
            ))
          }
        </Consulta>
      </Cartao>
      <Folha aberta={visivel} titulo={aberta ? 'Editar unidade' : 'Nova unidade'} aoFechar={() => setVisivel(false)}>
        <Ficha key={vez} unidade={aberta} unica={(unidades.data?.filter((u) => u.ativa).length ?? 0) <= 1} aoFechar={() => setVisivel(false)} />
      </Folha>
    </Pagina>
  );
}
