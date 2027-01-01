import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { conferirEvento, nomeTipo, paraSalvar, useEvento, type Evento, type Rascunho, type TipoEvento } from '@/dados/eventos';
import { lerDinheiro, mascaraDinheiro } from '@/dados/financeiro';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { agoraIso, mascaraData, mascaraHora, mostrarData } from '@/dados/validar';
import { espaco } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { Pagina } from '@/ui/Pagina';
import { Interruptor, Segmentado } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';

const numeros = (v: string) => v.replace(/\D/g, '');
const parte = (v: string | null | undefined, i: 0 | 1) => (v ? (i === 0 ? mostrarData(v) : v.split(' ')[1]) : '');

const Dupla = ({ a, b }: { a: ReactNode; b: ReactNode }) => (
  <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: espaco.sm }}>
    <View style={{ flex: 3 }}>{a}</View>
    <View style={{ flex: 2 }}>{b}</View>
  </View>
);

function Formulario({ e }: { e?: Evento }) {
  const router = useRouter();
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [r, setR] = useState<Rascunho>({
    tipo: e?.tipo ?? 'seminario', titulo: e?.titulo ?? '', descricao: e?.descricao ?? '', local: e?.local ?? '', link: e?.link ?? '',
    dia: parte(e?.comeca, 0), hora: parte(e?.comeca, 1), diaFim: e?.termina && e.termina.slice(0, 10) !== e.comeca.slice(0, 10) ? parte(e.termina, 0) : '', horaFim: parte(e?.termina, 1),
    ate: e?.inscricoes_ate ? mostrarData(e.inscricoes_ate) : '', vagas: `${e?.vagas ?? ''}`, preco: e?.preco ?? 0, idadeMin: `${e?.idade_min ?? ''}`, idadeMax: `${e?.idade_max ?? ''}`, publicado: e?.publicado ?? true,
  });
  const [avisar, setAvisar] = useState(true);
  const [erro, setErro] = useState<string>();
  const mudar = (x: Partial<Rascunho>) => {
    setErro(undefined);
    setR({ ...r, ...x });
  };
  const salvar = async () => {
    const falta = conferirEvento(r, agoraIso(), e?.publicado ? e.comeca : undefined) ?? (e && r.vagas !== '' && Number(r.vagas) < e.inscritos ? `Já há ${e.inscritos} inscritos. As vagas não podem ser menos que isso.` : null);
    if (falta) return setErro(falta);
    let id = '';
    const ok = await executar(async () => void (id = await chamar<string>('salvar_evento', { p_academia: academia.id, p_evento: e?.id ?? null, p: paraSalvar(r, avisar && !e?.publicado) })), { sucesso: r.publicado ? (e?.publicado ? 'Evento atualizado.' : 'Evento publicado.') : 'Rascunho salvo.', aoErro: setErro });
    if (ok) router.replace(`/a/${academia.id}/eventos/${id}` as Href);
  };
  return (
    <>
      <Segmentado rotulo="Tipo" opcoes={(Object.keys(nomeTipo) as TipoEvento[]).map((valor) => ({ valor, titulo: nomeTipo[valor] }))} valor={r.tipo} aoMudar={(tipo) => mudar({ tipo })} />
      <Campo rotulo="Nome" valor={r.titulo} aoMudar={(titulo) => mudar({ titulo })} maxLength={100} placeholder={r.tipo === 'competicao' ? 'Ex.: Campeonato estadual' : 'Ex.: Seminário de guarda'} />
      <Dupla a={<Campo rotulo="Dia" valor={r.dia} aoMudar={(v) => mudar({ dia: mascaraData(v) })} inputMode="numeric" placeholder="dd/mm/aaaa" />} b={<Campo rotulo="Começa às" valor={r.hora} aoMudar={(v) => mudar({ hora: mascaraHora(v) })} inputMode="numeric" placeholder="09:00" />} />
      <Dupla a={<Campo rotulo="Termina no dia" valor={r.diaFim} aoMudar={(v) => mudar({ diaFim: mascaraData(v) })} inputMode="numeric" placeholder="No mesmo dia" />} b={<Campo rotulo="Termina às" valor={r.horaFim} aoMudar={(v) => mudar({ horaFim: mascaraHora(v) })} inputMode="numeric" placeholder="Opcional" />} />
      <Campo rotulo="Local" valor={r.local} aoMudar={(local) => mudar({ local })} maxLength={160} placeholder="Nome do lugar e endereço" />
      <Campo rotulo="Descrição (opcional)" valor={r.descricao} aoMudar={(descricao) => mudar({ descricao })} maxLength={2000} multiline placeholder="Quem conduz, o que levar, como vai ser" />
      <Campo rotulo="Link do organizador (opcional)" valor={r.link} aoMudar={(link) => mudar({ link })} maxLength={290} inputMode="url" autoCapitalize="none" autoCorrect={false} ajuda={r.tipo === 'competicao' ? 'A inscrição aqui é com a academia. Se o organizador pedir inscrição própria, ela é feita no site dele.' : undefined} />
      <Cartao>
        <Campo rotulo="Preço por pessoa (R$)" valor={r.preco > 0 ? mascaraDinheiro(`${r.preco}`) : ''} aoMudar={(v) => mudar({ preco: lerDinheiro(v) })} inputMode="numeric" placeholder="De graça" ajuda={e && e.inscritos > 0 ? 'Vale para as próximas inscrições. Quem já se inscreveu mantém o valor.' : 'A cobrança sai na inscrição, com até 3 dias para pagar.'} />
        <Dupla a={<Campo rotulo="Inscrições até" valor={r.ate} aoMudar={(v) => mudar({ ate: mascaraData(v) })} inputMode="numeric" placeholder="Até começar" />} b={<Campo rotulo="Vagas" valor={r.vagas} aoMudar={(v) => mudar({ vagas: numeros(v) })} inputMode="numeric" maxLength={4} placeholder="Sem limite" />} />
        <Dupla a={<Campo rotulo="Idade mínima" valor={r.idadeMin} aoMudar={(v) => mudar({ idadeMin: numeros(v) })} inputMode="numeric" maxLength={2} placeholder="Qualquer" />} b={<Campo rotulo="Idade máxima" valor={r.idadeMax} aoMudar={(v) => mudar({ idadeMax: numeros(v) })} inputMode="numeric" maxLength={2} placeholder="Qualquer" />} />
      </Cartao>
      <Cartao>
        <Interruptor titulo="Publicar" descricao={r.publicado ? 'As famílias veem e se inscrevem' : 'Fica como rascunho, só para quem cuida de eventos'} ligado={r.publicado} aoMudar={(publicado) => mudar({ publicado })} />
        {r.publicado && !e?.publicado && <Interruptor titulo="Avisar quem pode participar" descricao="Aviso no app para os alunos ativos dessas idades" ligado={avisar} aoMudar={setAvisar} />}
        {e?.publicado && e.inscritos > 0 && <Texto cor="textoSuave">Se o dia, a hora ou o local mudar, quem se inscreveu é avisado.</Texto>}
      </Cartao>
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <Botao titulo="Salvar evento" largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}

function Existente({ id }: { id: string }) {
  return <Consulta consulta={useEvento(id)}>{(e) => <Formulario e={e} />}</Consulta>;
}

export default function EditarEvento() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const base = `/a/${academia.id}`;
  if (!pode('eventos.publicar')) return <SemPermissao voltar={() => router.replace(base as Href)} />;
  return (
    <Pagina estreita titulo={id ? 'Editar evento' : 'Novo evento'} voltarPara={`${base}/eventos${id ? `/${id}` : ''}`}>
      {id ? <Existente id={id} /> : <Formulario />}
    </Pagina>
  );
}
