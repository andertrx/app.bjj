import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import type { Unidade } from '@/dados/consultas';
import { DIAS, DIAS_CURTOS, juntarBlocos, ORDEM, separarBlocos, type Bloco } from '@/dados/horarios';
import { chamar } from '@/dados/supabase';
import type { TurmaCompleta } from '@/dados/turmas';
import { useAcao } from '@/dados/useAcao';
import { horaValida, mascaraHora } from '@/dados/validar';
import { espaco } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Plus } from '@/ui/icones';
import { Secao } from '@/ui/Pagina';
import { Filtro, Interruptor } from '@/ui/Selecao';
import { Texto } from '@/ui/Texto';

const numero = (v: string) => v.replace(/\D/g, '').slice(0, 3);
const blocoNovo: Bloco = { dias: [], hora: '', duracao: '60' };

export function FormularioTurma({ turma, unidades, professores }: { turma?: TurmaCompleta; unidades: Unidade[]; professores: { id: string; nome: string }[] }) {
  const router = useRouter();
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const escolhas = unidades.filter((u) => u.ativa || u.id === turma?.unidade_id);
  const [d, setD] = useState({
    nome: turma?.nome ?? '',
    unidade_id: turma?.unidade_id ?? escolhas[0]?.id ?? '',
    vagas: String(turma?.vagas ?? 30),
    idade_min: turma?.idade_min?.toString() ?? '',
    idade_max: turma?.idade_max?.toString() ?? '',
    exige_reserva: turma?.exige_reserva ?? false,
    professores: turma?.professores_id ?? [],
  });
  const [blocos, setBlocos] = useState<Bloco[]>(turma ? juntarBlocos(turma.horarios) : [blocoNovo]);
  const [tentou, setTentou] = useState(false);
  const [erro, setErro] = useState<string>();
  const mudar = (parte: Partial<typeof d>) => setD({ ...d, ...parte });
  const mudarBloco = (i: number, parte: Partial<Bloco>) => setBlocos(blocos.map((b, j) => (j === i ? { ...b, ...parte } : b)));

  const erroBloco = (b: Bloco) =>
    b.dias.length === 0 ? 'Escolha ao menos um dia.' : !horaValida(b.hora) ? 'Informe a hora no formato 19:00.' : Number(b.duracao) < 15 || Number(b.duracao) > 300 ? 'A duração vai de 15 a 300 minutos.' : undefined;
  const horarios = separarBlocos(blocos);
  const repetido = new Set(horarios.map((h) => `${h.dia}${h.hora}`)).size < horarios.length;
  const erros = {
    nome: d.nome.trim().length < 2 ? 'Informe o nome da turma.' : undefined,
    vagas: Number(d.vagas) < 1 || Number(d.vagas) > 300 ? 'De 1 a 300 vagas.' : undefined,
    idade: d.idade_min && d.idade_max && Number(d.idade_min) > Number(d.idade_max) ? 'A idade mínima é maior que a máxima.' : undefined,
  };

  const salvar = async () => {
    setTentou(true);
    if (Object.values(erros).some(Boolean) || blocos.some(erroBloco)) return setErro('Confira os campos marcados acima.');
    if (repetido) return setErro('O mesmo dia e horário aparece duas vezes.');
    setErro(undefined);
    let id = '';
    const ok = await executar(
      async () => {
        id = await chamar<string>('salvar_turma', { p_academia: academia.id, p_turma: turma?.id ?? null, p_dados: { ...d, horarios } });
      },
      { sucesso: turma ? 'Turma atualizada.' : 'Turma criada. As aulas já estão na agenda.', aoErro: setErro },
    );
    if (ok) router.replace(`/a/${academia.id}/turmas/${id}` as Href);
  };

  return (
    <>
      <Campo rotulo="Nome da turma" valor={d.nome} aoMudar={(nome) => mudar({ nome })} maxLength={60} placeholder="Ex.: Infantil manhã" erro={tentou ? erros.nome : undefined} />
      {escolhas.length > 1 && (
        <View style={{ gap: espaco.xs }}>
          <Texto variante="rotulo">Unidade</Texto>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
            {escolhas.map((u) => (
              <Filtro key={u.id} titulo={u.nome} ativo={d.unidade_id === u.id} aoMudar={() => mudar({ unidade_id: u.id })} />
            ))}
          </View>
        </View>
      )}

      <Secao titulo="Dias e horários" texto={turma ? 'A mudança vale para as próximas aulas. As que já passaram não mudam.' : undefined}>
        {blocos.map((b, i) => (
          <Cartao key={i}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
              {ORDEM.map((dia) => (
                <Filtro key={dia} titulo={DIAS_CURTOS[dia]} rotulo={`${DIAS[dia]}, horário ${i + 1}`} ativo={b.dias.includes(dia)} aoMudar={(v) => mudarBloco(i, { dias: v ? [...b.dias, dia] : b.dias.filter((x) => x !== dia) })} />
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: espaco.sm }}>
              <View style={{ flex: 1 }}>
                <Campo rotulo="Começa às" valor={b.hora} aoMudar={(v) => mudarBloco(i, { hora: mascaraHora(v) })} inputMode="numeric" placeholder="19:00" />
              </View>
              <View style={{ flex: 1 }}>
                <Campo rotulo="Minutos" valor={b.duracao} aoMudar={(v) => mudarBloco(i, { duracao: numero(v) })} inputMode="numeric" />
              </View>
            </View>
            {tentou && erroBloco(b) && (
              <Texto variante="legenda" cor="perigo" role="alert">
                {erroBloco(b)}
              </Texto>
            )}
            {blocos.length > 1 && <Botao titulo="Retirar horário" variante="discreto" aoTocar={() => setBlocos(blocos.filter((_, j) => j !== i))} />}
          </Cartao>
        ))}
        <Botao titulo="Outro horário" icone={Plus} variante="secundario" aoTocar={() => setBlocos([...blocos, blocoNovo])} />
      </Secao>

      <Secao titulo="Professores">
        {professores.length === 0 ? (
          <Cartao>
            <Texto cor="textoSuave">Ninguém na equipe tem a função de professor ainda. Você pode criar a turma agora e escolher depois.</Texto>
          </Cartao>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
            {professores.map((p) => (
              <Filtro key={p.id} titulo={p.nome} ativo={d.professores.includes(p.id)} aoMudar={(v) => mudar({ professores: v ? [...d.professores, p.id] : d.professores.filter((x) => x !== p.id) })} />
            ))}
          </View>
        )}
      </Secao>

      <Secao titulo="Vagas">
        <Campo rotulo="Vagas por aula" valor={d.vagas} aoMudar={(v) => mudar({ vagas: numero(v) })} inputMode="numeric" erro={tentou ? erros.vagas : undefined} />
        <Interruptor
          titulo="Reservar aula por aula"
          descricao={d.exige_reserva ? 'Cada aluno reserva a aula em que vai. Estar na turma não garante lugar.' : 'Desligado: quem está na turma tem lugar garantido em todas as aulas.'}
          ligado={d.exige_reserva}
          aoMudar={(exige_reserva) => mudar({ exige_reserva })}
        />
      </Secao>

      <Secao titulo="Idade (opcional)">
        <View style={{ flexDirection: 'row', gap: espaco.sm }}>
          <View style={{ flex: 1 }}>
            <Campo rotulo="De" valor={d.idade_min} aoMudar={(v) => mudar({ idade_min: numero(v) })} inputMode="numeric" />
          </View>
          <View style={{ flex: 1 }}>
            <Campo rotulo="Até" valor={d.idade_max} aoMudar={(v) => mudar({ idade_max: numero(v) })} inputMode="numeric" />
          </View>
        </View>
        {tentou && erros.idade && (
          <Texto variante="legenda" cor="perigo" role="alert">
            {erros.idade}
          </Texto>
        )}
      </Secao>

      {erro && (
        <Cartao>
          <Texto cor="perigo" role="alert">
            {erro}
          </Texto>
        </Cartao>
      )}
      <Botao titulo={turma ? 'Salvar turma' : 'Criar turma'} largo carregando={executando} aoTocar={() => void salvar()} />
    </>
  );
}
