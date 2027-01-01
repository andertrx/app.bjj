import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { useUnidades } from '@/dados/consultas';
import { DIAS } from '@/dados/horarios';
import { chamar } from '@/dados/supabase';
import { useFeriados } from '@/dados/turmas';
import { useAcao } from '@/dados/useAcao';
import { diaDaSemana, hojeIso, lerData, mascaraData, mostrarData } from '@/dados/validar';
import { espaco } from '@/tema/tokens';
import { Cartao, Item } from '@/ui/Basicos';
import { Botao, BotaoIcone } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { Mensagem, SemPermissao } from '@/ui/Estados';
import { PartyPopper, Plus, Trash2 } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';
import { Filtro } from '@/ui/Selecao';
import { Confirmacao, Folha } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

function Novo({ aoFechar }: { aoFechar: () => void }) {
  const { academia } = useAcademia();
  const unidades = useUnidades(academia.id).data?.filter((u) => u.ativa) ?? [];
  const { executar, executando } = useAcao();
  const [data, setData] = useState('');
  const [nome, setNome] = useState('');
  const [unidade, setUnidade] = useState<string | null>(null);
  const [erro, setErro] = useState<{ data?: string; nome?: string }>({});
  const salvar = async () => {
    const iso = lerData(data);
    const e = { data: iso === null ? 'Use o formato dia/mês/ano.' : iso < hojeIso() ? 'Escolha uma data a partir de hoje.' : undefined, nome: nome.trim().length < 2 ? 'Informe o nome.' : undefined };
    setErro(e);
    if (e.data || e.nome) return;
    const ok = await executar(() => chamar('salvar_feriado', { p_academia: academia.id, p_data: iso, p_nome: nome, p_unidade: unidade }), { sucesso: 'Dia marcado. As aulas dele foram canceladas.', aoErro: (m) => setErro({ data: m }) });
    if (ok) aoFechar();
  };
  return (
    <>
      <Campo rotulo="Data" valor={data} aoMudar={(v) => setData(mascaraData(v))} inputMode="numeric" placeholder="dd/mm/aaaa" erro={erro.data} />
      <Campo rotulo="Nome" valor={nome} aoMudar={setNome} maxLength={60} placeholder="Ex.: Carnaval" erro={erro.nome} />
      {unidades.length > 1 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
          <Filtro titulo="Todas as unidades" ativo={unidade === null} aoMudar={() => setUnidade(null)} />
          {unidades.map((u) => (
            <Filtro key={u.id} titulo={u.nome} ativo={unidade === u.id} aoMudar={() => setUnidade(u.id)} />
          ))}
        </View>
      )}
      <Texto cor="textoSuave">As aulas desse dia aparecem como canceladas na agenda.</Texto>
      <Botao titulo="Marcar dia sem aula" largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}

export default function Feriados() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const feriados = useFeriados(academia.id, pode('turmas.gerenciar'));
  const { executar } = useAcao();
  const [novo, setNovo] = useState(false);
  const [retirar, setRetirar] = useState<{ id: string; nome: string } | null>(null);
  if (!pode('turmas.gerenciar')) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}`)} />;
  return (
    <Pagina titulo="Feriados e folgas" voltarPara={`/a/${academia.id}/ajustes`} acao={<Botao titulo="Novo dia" icone={Plus} aoTocar={() => setNovo(true)} />}>
      <Consulta consulta={feriados}>
        {(lista) =>
          lista.length === 0 ? (
            <Mensagem icone={PartyPopper} titulo="Nenhum dia marcado" texto="Marque feriados e folgas para tirar as aulas desses dias." acao={{ titulo: 'Marcar dia', aoTocar: () => setNovo(true) }} />
          ) : (
            <Cartao semPreenchimento>
              {lista.map((f, i) => (
                <Item key={f.id} titulo={f.nome} detalhe={`${DIAS[diaDaSemana(f.data)]}, ${mostrarData(f.data)}. ${f.unidade ?? 'Todas as unidades'}`} fim={<BotaoIcone icone={Trash2} rotulo={`Retirar ${f.nome}`} aoTocar={() => setRetirar(f)} />} ultimo={i === lista.length - 1} />
              ))}
            </Cartao>
          )
        }
      </Consulta>
      <Folha aberta={novo} titulo="Dia sem aula" aoFechar={() => setNovo(false)}>
        {novo && <Novo aoFechar={() => setNovo(false)} />}
      </Folha>
      <Confirmacao
        aberta={retirar !== null}
        titulo={`Retirar ${retirar?.nome ?? ''}?`}
        texto="As aulas desse dia voltam para a agenda."
        acao="Retirar"
        aoFechar={() => setRetirar(null)}
        aoConfirmar={() => {
          const id = retirar?.id;
          setRetirar(null);
          void executar(() => chamar('remover_feriado', { p_feriado: id }), { sucesso: 'As aulas voltaram para a agenda.' });
        }}
      />
    </Pagina>
  );
}
