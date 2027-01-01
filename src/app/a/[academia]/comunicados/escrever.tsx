import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { comAlvos, conferirComunicado, dataDe, descreverPrevia, horaDe, nomePublico, useComunicado, useFalaComTodos, usePrevia, type Comunicado, type Publico, type Rascunho } from '@/dados/avisos';
import { useUnidades } from '@/dados/consultas';
import { chamar } from '@/dados/supabase';
import { useTurmas } from '@/dados/turmas';
import { useAcao } from '@/dados/useAcao';
import { agoraIso, hojeIso, lerData, mascaraData, mascaraHora, mostrarData, somarDias } from '@/dados/validar';
import { espaco } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { Mensagem, SemPermissao } from '@/ui/Estados';
import { Megaphone } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';
import { Filtro, Interruptor } from '@/ui/Selecao';
import { Confirmacao } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

function Alvos({ publico, soMinhas, valor, aoMudar }: { publico: 'turmas' | 'unidades'; soMinhas: boolean; valor: string[]; aoMudar: (v: string[]) => void }) {
  const { academia } = useAcademia();
  const turmas = useTurmas(academia.id);
  const unidades = useUnidades(academia.id);
  const mostrar = (opcoes: { id: string; nome: string }[], vazio: string) =>
    opcoes.length === 0 ? (
      <Texto cor="textoSuave">{vazio}</Texto>
    ) : (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
        {opcoes.map((o) => (
          <Filtro key={o.id} titulo={o.nome} ativo={valor.includes(o.id)} aoMudar={(v) => aoMudar(v ? [...valor, o.id] : valor.filter((x) => x !== o.id))} />
        ))}
      </View>
    );
  return (
    <View style={{ gap: espaco.xs }}>
      <Texto variante="rotulo">{publico === 'turmas' ? 'Quais turmas' : 'Quais unidades'}</Texto>
      {publico === 'turmas' ? (
        <Consulta consulta={turmas} linhas={1}>
          {(l) => mostrar(l.filter((t) => t.ativa && (!soMinhas || t.minha)), soMinhas ? 'Você ainda não está em nenhuma turma.' : 'Nenhuma turma ativa.')}
        </Consulta>
      ) : (
        <Consulta consulta={unidades} linhas={1}>
          {(l) => mostrar(l.filter((u) => u.ativa), 'Nenhuma unidade ativa.')}
        </Consulta>
      )}
    </View>
  );
}

function Formulario({ c, soMinhas }: { c: Comunicado | null; soMinhas: boolean }) {
  const router = useRouter();
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [r, setR] = useState<Rascunho>({
    titulo: c?.titulo ?? '',
    texto: c?.texto ?? '',
    publico: c?.publico ?? (soMinhas ? 'turmas' : 'todos'),
    alvos: c?.alvos.map((a) => a.id) ?? [],
    agendar: c !== null,
    data: c ? dataDe(c.publicar_em!) : mostrarData(somarDias(hojeIso(), 1)),
    hora: c ? horaDe(c.publicar_em!) : '09:00',
  });
  const [erro, setErro] = useState<string>();
  const [confirmar, setConfirmar] = useState(false);
  const mudar = (x: Partial<Rascunho>) => {
    setErro(undefined);
    setR({ ...r, ...x });
  };
  const previa = usePrevia(academia.id, r.publico, r.alvos);
  const ninguem = previa.data?.contas === 0;

  const salvar = async () => {
    setConfirmar(false);
    const ok = await executar(
      () =>
        chamar('salvar_comunicado', {
          p_academia: academia.id,
          p_comunicado: c?.id ?? null,
          p: { titulo: r.titulo, texto: r.texto, publico: r.publico, alvos: r.publico && comAlvos(r.publico) ? r.alvos : [], ...(r.agendar ? { data: lerData(r.data), hora: r.hora } : {}) },
        }),
      { sucesso: r.agendar ? 'Comunicado agendado.' : 'Comunicado enviado.', aoErro: setErro },
    );
    if (ok) router.replace(`/a/${academia.id}/comunicados` as Href);
  };
  const conferir = () => {
    const falta = conferirComunicado(r, agoraIso()) ?? (!r.agendar && ninguem ? 'Ninguém receberia agora. Mude o público ou convide as pessoas para o app.' : null);
    if (falta) return setErro(falta);
    if (r.agendar) void salvar();
    else setConfirmar(true);
  };

  return (
    <>
      <Campo rotulo="Título" valor={r.titulo} aoMudar={(titulo) => mudar({ titulo })} maxLength={80} placeholder="Ex.: Seminário no sábado" />
      <Campo rotulo="Comunicado" valor={r.texto} aoMudar={(texto) => mudar({ texto })} maxLength={2000} multiline ajuda={r.texto.length > 1500 ? `${r.texto.length} de 2.000 letras` : 'Não escreva dados pessoais ou de saúde de ninguém.'} />
      {!soMinhas && (
        <View style={{ gap: espaco.xs }}>
          <Texto variante="rotulo">Quem vai receber</Texto>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
            {(Object.keys(nomePublico) as Publico[]).map((p) => (
              <Filtro key={p} titulo={nomePublico[p]} ativo={r.publico === p} aoMudar={() => mudar({ publico: p, alvos: [] })} />
            ))}
          </View>
        </View>
      )}
      {r.publico && comAlvos(r.publico) && <Alvos publico={r.publico as 'turmas' | 'unidades'} soMinhas={soMinhas} valor={r.alvos} aoMudar={(alvos) => mudar({ alvos })} />}
      {previa.data && r.publico && (
        <Texto cor={ninguem ? 'alerta' : 'textoSuave'} role="status">
          {descreverPrevia(previa.data, r.publico)}
          {r.publico !== 'equipe' && previa.data.contas > 0 ? ' Crianças recebem pela conta do responsável.' : ''}
        </Texto>
      )}
      <Cartao>
        <Interruptor titulo="Agendar para depois" descricao="O público é conferido de novo na hora de enviar" ligado={r.agendar} aoMudar={(agendar) => mudar({ agendar })} />
        {r.agendar && (
          <View style={{ flexDirection: 'row', gap: espaco.sm }}>
            <View style={{ flex: 3 }}>
              <Campo rotulo="Dia" valor={r.data} aoMudar={(v) => mudar({ data: mascaraData(v) })} inputMode="numeric" placeholder="dd/mm/aaaa" />
            </View>
            <View style={{ flex: 2 }}>
              <Campo rotulo="Hora" valor={r.hora} aoMudar={(v) => mudar({ hora: mascaraHora(v) })} inputMode="numeric" placeholder="09:00" />
            </View>
          </View>
        )}
      </Cartao>
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <Botao titulo={r.agendar ? 'Agendar' : 'Enviar agora'} largo carregando={executando} aoTocar={conferir} />
      <Confirmacao
        aberta={confirmar}
        titulo="Enviar agora?"
        texto={`"${r.titulo.trim()}". ${previa.data && r.publico ? descreverPrevia(previa.data, r.publico) : ''} Depois de enviado, não dá para mudar o texto, só retirar.`}
        acao="Enviar comunicado"
        tom="primario"
        aoFechar={() => setConfirmar(false)}
        aoConfirmar={() => void salvar()}
      />
    </>
  );
}

export default function Escrever() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const atual = useComunicado(id ?? '', Boolean(id));
  const comTodos = useFalaComTodos(academia.id, pode('comunicados.enviar'));
  if (!pode('comunicados.enviar')) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}`)} />;
  return (
    <Pagina estreita titulo={id ? 'Editar comunicado' : 'Novo comunicado'} voltarPara={`/a/${academia.id}/comunicados${id ? `/${id}` : ''}`}>
      <Consulta consulta={comTodos}>
        {(todos) =>
          id ? (
            <Consulta consulta={atual}>{(c) => (c.publicado_em ? <Mensagem icone={Megaphone} titulo="Este comunicado já saiu" texto="O texto não muda mais. Se precisar, retire e escreva outro." /> : <Formulario key={c.id} c={c} soMinhas={!todos} />)}</Consulta>
          ) : (
            <Formulario c={null} soMinhas={!todos} />
          )
        }
      </Consulta>
    </Pagina>
  );
}
