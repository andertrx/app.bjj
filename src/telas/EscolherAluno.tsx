import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { useAlunos, type AlunoLista } from '@/dados/alunos';
import { mensagemDoErro } from '@/dados/erros';
import { faixaDeIdade } from '@/dados/turmas';
import { idade } from '@/dados/validar';
import { espaco } from '@/tema/tokens';
import { Avatar, Cartao, Item } from '@/ui/Basicos';
import { Campo } from '@/ui/Campo';
import { CarregandoLista } from '@/ui/Estados';
import { Confirmacao } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';
import { useEspera } from '@/ui/useEspera';

type Props = {
  /** Quem já está: não aparece na lista. */
  fora: string[];
  idades: { idade_min: number | null; idade_max: number | null };
  aoEscolher: (a: AlunoLista, foraDaIdade: boolean) => void;
};

export function EscolherAluno({ fora, idades, aoEscolher }: Props) {
  const { academia } = useAcademia();
  const [busca, setBusca] = useState('');
  const [confirmar, setConfirmar] = useState<AlunoLista | null>(null);
  const consulta = useAlunos(academia.id, { busca: useEspera(busca.trim()), situacao: 'ativo' });
  const lista = consulta.data?.pages[0].alunos.filter((a) => !fora.includes(a.id)).slice(0, 8);
  const escolher = (a: AlunoLista) => {
    const anos = idade(a.nascimento);
    if ((idades.idade_min !== null && anos < idades.idade_min) || (idades.idade_max !== null && anos > idades.idade_max)) setConfirmar(a);
    else aoEscolher(a, false);
  };
  return (
    <>
      <Campo tipo="busca" rotulo="Nome do aluno" valor={busca} aoMudar={setBusca} autoFocus />
      <Cartao semPreenchimento>
        {!lista && !consulta.error && <CarregandoLista linhas={3} />}
        {!lista && consulta.error && (
          <View style={{ padding: espaco.md }}>
            <Texto cor="textoSuave">{mensagemDoErro(consulta.error)}</Texto>
          </View>
        )}
        {lista?.length === 0 && (
          <View style={{ padding: espaco.md }}>
            <Texto cor="textoSuave">{busca ? 'Nenhum aluno ativo com esse nome.' : 'Não há outros alunos ativos para incluir.'}</Texto>
          </View>
        )}
        {lista?.map((a, i) => (
          <Item key={a.id} titulo={a.nome} detalhe={`${idade(a.nascimento)} anos. Matrícula ${a.matricula}`} inicio={<Avatar nome={a.nome} />} aoTocar={() => escolher(a)} ultimo={i === lista.length - 1} />
        ))}
      </Cartao>
      <Confirmacao
        aberta={confirmar !== null}
        titulo="Fora da faixa de idade"
        texto={confirmar ? `${confirmar.nome} tem ${idade(confirmar.nascimento)} anos. Esta turma é para: ${(faixaDeIdade(idades) ?? '').toLowerCase()}. Incluir mesmo assim?` : ''}
        acao="Incluir mesmo assim"
        tom="primario"
        aoFechar={() => setConfirmar(null)}
        aoConfirmar={() => {
          const a = confirmar;
          setConfirmar(null);
          if (a) aoEscolher(a, true);
        }}
      />
    </>
  );
}
