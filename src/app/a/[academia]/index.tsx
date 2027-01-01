import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { listarPapeis, useAcesso } from '@/dados/acesso';
import { useAlunos } from '@/dados/alunos';
import { useEquipe, useUnidades } from '@/dados/consultas';
import { useTema } from '@/tema/Tema';
import { espaco, raio } from '@/tema/tokens';
import { Cartao, Indicador, Item, Progresso } from '@/ui/Basicos';
import { Consulta } from '@/ui/Consulta';
import { Check, MapPin } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { Texto } from '@/ui/Texto';

type Passo = { titulo: string; detalhe: string; feito: boolean; href: string };

/** Primeiros passos. Cada um se completa sozinho quando o dado existe. */
function PrimeirosPassos({ passos }: { passos: Passo[] }) {
  const { cores } = useTema();
  const router = useRouter();
  const feitos = passos.filter((p) => p.feito).length;
  if (feitos === passos.length) return null;
  return (
    <Secao titulo="Deixe a academia pronta">
      <Cartao semPreenchimento>
        <View style={{ padding: espaco.md, gap: espaco.xs }}>
          <Texto variante="rotulo" cor="textoSuave">
            {feitos} de {passos.length} feitos
          </Texto>
          <Progresso valor={feitos / passos.length} rotulo="Primeiros passos" />
        </View>
        {passos.map((p, i) => (
          <Item
            key={p.titulo}
            titulo={p.titulo}
            detalhe={p.feito ? 'Feito' : p.detalhe}
            inicio={
              <View style={{ width: 28, height: 28, borderRadius: raio.cheio, alignItems: 'center', justifyContent: 'center', borderWidth: p.feito ? 0 : 2, borderColor: cores.bordaControle, backgroundColor: p.feito ? cores.sucessoFundo : 'transparent' }}>
                {p.feito && <Check size={18} color={cores.sucesso} strokeWidth={2.6} />}
              </View>
            }
            aoTocar={p.feito ? undefined : () => router.push(p.href as Href)}
            ultimo={i === passos.length - 1}
          />
        ))}
      </Cartao>
    </Secao>
  );
}

export default function InicioAcademia() {
  const { cores } = useTema();
  const { academia, pode } = useAcademia();
  const { data: acesso } = useAcesso();
  const unidades = useUnidades(academia.id);
  const equipe = useEquipe(academia.id, pode('equipe.gerenciar'));
  const alunos = useAlunos(academia.id, {}, pode('alunos.ver'));
  const router = useRouter();
  const contagem = alunos.data?.pages[0].contagem;
  const base = `/a/${academia.id}`;

  const pronto = unidades.data && (equipe.data || !pode('equipe.gerenciar')) && (contagem || !pode('alunos.ver'));
  const passos: Passo[] = pronto
    ? [
        ...(pode('academia.editar') ? [{ titulo: 'Colocar a logo', detalhe: 'Ela aparece para a equipe e nos convites', feito: academia.logo !== null, href: `${base}/ajustes/identidade` }] : []),
        ...(pode('unidades.gerenciar') ? [{ titulo: 'Informar o endereço', detalhe: 'Para todos saberem onde é o treino', feito: unidades.data.some((u) => u.endereco), href: `${base}/ajustes/unidades` }] : []),
        ...(pode('equipe.gerenciar') ? [{ titulo: 'Convidar a equipe', detalhe: 'Professores, recepção e gestores', feito: (equipe.data?.pessoas.length ?? 0) > 1 || (equipe.data?.convites.length ?? 0) > 0, href: `${base}/equipe` }] : []),
        ...(pode('alunos.editar') && contagem ? [{ titulo: 'Cadastrar o primeiro aluno', detalhe: 'Com o responsável, se for menor de idade', feito: contagem.ativo + contagem.trancado + contagem.inativo > 0, href: `${base}/alunos/novo` }] : []),
      ]
    : [];

  return (
    <Pagina titulo={`Olá, ${acesso?.conta.nome.split(' ')[0] ?? ''}`} texto={`${academia.nome}. Sua função: ${listarPapeis(academia.papeis)}.`}>
      <PrimeirosPassos passos={passos} />
      {contagem && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
          <Indicador titulo="Alunos ativos" valor={`${contagem.ativo}`} aoTocar={() => router.push(`${base}/alunos` as Href)} />
          <Indicador titulo="Trancados" valor={`${contagem.trancado}`} aoTocar={() => router.push(`${base}/alunos?situacao=trancado` as Href)} />
        </View>
      )}
      <Secao titulo="Unidades">
        <Cartao semPreenchimento>
          <Consulta consulta={unidades} linhas={1}>
            {(lista) => {
              const ativas = lista.filter((u) => u.ativa);
              return ativas.map((u, i) => <Item key={u.id} titulo={u.nome} detalhe={u.endereco ?? 'Endereço ainda não informado'} inicio={<MapPin size={22} color={cores.textoSuave} />} ultimo={i === ativas.length - 1} />);
            }}
          </Consulta>
        </Cartao>
      </Secao>
    </Pagina>
  );
}
