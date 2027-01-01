import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { cabeNaIdade, usePedido, type Pedido } from '@/dados/matricula';
import { chamar } from '@/dados/supabase';
import { resumoHorarios, useTurmas } from '@/dados/turmas';
import { useAcao } from '@/dados/useAcao';
import { hojeIso, idade, lerData, mascaraCpf, mascaraData, mascaraTelefone, mostrarData } from '@/dados/validar';
import { Linha } from '@/telas/Linha';
import { espaco } from '@/tema/tokens';
import { Cartao, Selo } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { Mensagem, SemPermissao } from '@/ui/Estados';
import { ClipboardList } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Filtro } from '@/ui/Selecao';
import { Folha, useAviso } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

const fone = (v?: string) => v && mascaraTelefone(v);

function Analise({ p }: { p: Pedido }) {
  const router = useRouter();
  const avisar = useAviso();
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const turmas = useTurmas(academia.id);
  const [turma, setTurma] = useState<string | null>(p.turma?.id ?? null);
  const [inicio, setInicio] = useState(mostrarData(hojeIso()));
  const [usar, setUsar] = useState<string | null>(null);
  const [erro, setErro] = useState<string>();
  const [recusar, setRecusar] = useState(false);
  const [motivo, setMotivo] = useState('');
  const anos = idade(p.aluno.nascimento);
  const opcoes = (turmas.data ?? []).filter((t) => t.ativa && t.unidade_id === p.unidade_id && (t.id === p.turma_id || cabeNaIdade(t, anos)));
  const escolhida = opcoes.find((t) => t.id === turma);

  const aprovar = async () => {
    const dia = lerData(inicio);
    if (!dia) return setErro('Início: use o formato dia/mês/ano.');
    setErro(undefined);
    let r = { aluno: '', inscricao: null as string | null };
    const ok = await executar(
      async () => {
        r = await chamar('aprovar_pedido', { p_pedido: p.id, p_inicio: dia, p_turma: turma, p_aluno: usar });
      },
      { aoErro: setErro, esquecer: ['pedido'] },
    );
    if (!ok) return;
    avisar({ texto: r.inscricao === 'espera' ? 'Matrícula aprovada. A turma está cheia: entrou na espera.' : 'Matrícula aprovada.' });
    router.replace(`/a/${academia.id}/alunos/${r.aluno}` as Href);
  };

  return (
    <>
      <Cartao>
        <View>
          <Texto variante="subtitulo">{p.aluno.nome}</Texto>
          <Texto cor="textoSuave">
            {mostrarData(p.aluno.nascimento)}, {anos} anos. {p.unidade}
          </Texto>
        </View>
        <Linha rotulo="Telefone" valor={fone(p.aluno.telefone)} />
        <Linha rotulo="E-mail" valor={p.aluno.email} />
        <Linha rotulo="CPF" valor={p.aluno.cpf && mascaraCpf(p.aluno.cpf)} />
        <Linha rotulo="Endereço" valor={p.aluno.endereco} />
        <Linha rotulo="Emergência" valor={[p.aluno.emergencia_nome, fone(p.aluno.emergencia_telefone)].filter(Boolean).join(', ')} />
        <View style={{ flexDirection: 'row' }}>
          <Selo titulo={p.respondeu_saude ? 'Saúde respondida' : 'Saúde pendente'} tom={p.respondeu_saude ? 'sucesso' : 'alerta'} />
        </View>
        <Texto variante="legenda" cor="textoSuave">
          Enviado por {p.conta.nome} ({p.conta.email}) em {new Date(p.criado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}.
        </Texto>
      </Cartao>

      {p.responsavel && (
        <Secao titulo="Responsável">
          <Cartao>
            {p.responsavel_existente ? (
              <>
                <Texto variante="destaque">
                  {p.responsavel_existente.nome} ({p.responsavel.parentesco})
                </Texto>
                <Texto cor="textoSuave">
                  Já cadastrado{p.responsavel_existente.dependentes.length > 0 ? `. Responsável por ${p.responsavel_existente.dependentes.join(', ')}` : ''}. Será usado o mesmo cadastro.
                </Texto>
              </>
            ) : (
              <>
                <Texto variante="destaque">
                  {p.responsavel.nome} ({p.responsavel.parentesco})
                </Texto>
                <Linha rotulo="Telefone" valor={fone(p.responsavel.telefone)} />
                <Linha rotulo="E-mail" valor={p.responsavel.email} />
                <Linha rotulo="CPF" valor={p.responsavel.cpf && mascaraCpf(p.responsavel.cpf)} />
              </>
            )}
          </Cartao>
        </Secao>
      )}

      {p.parecidos.length > 0 && (
        <Secao titulo="Pode já estar cadastrado" texto="Se for a mesma pessoa, use o cadastro que existe: o acesso e as autorizações vão para ele.">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
            {p.parecidos.map((x) => (
              <Filtro key={x.id} titulo={`Usar ${x.nome}, matrícula ${x.matricula}`} ativo={usar === x.id} aoMudar={(v) => setUsar(v ? x.id : null)} />
            ))}
          </View>
        </Secao>
      )}

      <Secao titulo="Turma" texto={p.turma ? `A pessoa pediu ${p.turma.nome}.` : 'A pessoa deixou para combinar.'}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
          <Filtro titulo="Decidir depois" ativo={turma === null} aoMudar={() => setTurma(null)} />
          {opcoes.map((t) => (
            <Filtro key={t.id} titulo={t.nome} ativo={turma === t.id} aoMudar={() => setTurma(t.id)} />
          ))}
        </View>
        {escolhida && (
          <Texto cor={cabeNaIdade(escolhida, anos) ? 'textoSuave' : 'alerta'}>
            {resumoHorarios(escolhida.horarios)}. {escolhida.exige_reserva ? 'Com reserva aula por aula.' : `${escolhida.inscritos} de ${escolhida.vagas} vagas ocupadas.`}
            {cabeNaIdade(escolhida, anos) ? '' : ' Atenção: fora da idade da turma.'}
          </Texto>
        )}
      </Secao>
      <Campo rotulo="Início na academia" valor={inicio} aoMudar={(v) => setInicio(mascaraData(v))} inputMode="numeric" placeholder="dd/mm/aaaa" />
      {erro && (
        <Texto cor="perigo" role="alert">
          {erro}
        </Texto>
      )}
      <View style={{ gap: espaco.xs }}>
        <Botao titulo="Aprovar matrícula" largo carregando={executando} aoTocar={() => void aprovar()} />
        <Botao titulo="Recusar" variante="secundario" largo aoTocar={() => setRecusar(true)} />
      </View>

      <Folha aberta={recusar} titulo={`Recusar ${p.aluno.nome}?`} aoFechar={() => setRecusar(false)}>
        <Texto cor="textoSuave">Os dados enviados são apagados agora. A pessoa vê o motivo na conta dela e pode enviar outro pedido.</Texto>
        <Campo rotulo="Motivo (opcional)" valor={motivo} aoMudar={setMotivo} maxLength={300} ajuda="A pessoa vai ler este texto." />
        <Botao
          titulo="Recusar matrícula"
          variante="perigo"
          largo
          carregando={executando}
          aoTocar={() =>
            void executar(() => chamar('recusar_pedido', { p_pedido: p.id, p_motivo: motivo }), { sucesso: 'Matrícula recusada.', esquecer: ['pedido'] }).then((ok) => {
              if (!ok) return;
              setRecusar(false);
              router.replace(`/a/${academia.id}/matriculas` as Href);
            })
          }
        />
      </Folha>
    </>
  );
}

export default function TelaPedido() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const { pedido: id } = useLocalSearchParams<{ pedido: string }>();
  const pedido = usePedido(id);
  if (!pode('alunos.editar') || !pode('alunos.contato')) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}`)} />;
  return (
    <Pagina estreita titulo="Analisar matrícula" voltarPara={`/a/${academia.id}/matriculas`}>
      <Consulta consulta={pedido}>{(p) =>
          p ? (
            <Analise key={p.id} p={p} />
          ) : (
            <Mensagem icone={ClipboardList} titulo="Este pedido já foi respondido" texto="Alguém da equipe já analisou, ou a pessoa desistiu." acao={{ titulo: 'Ver os outros', aoTocar: () => router.replace(`/a/${academia.id}/matriculas` as Href) }} />
          )
        }</Consulta>
    </Pagina>
  );
}
