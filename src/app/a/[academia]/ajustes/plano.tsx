import { Redirect, useRouter, type Href } from 'expo-router';
import { Platform } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { reais } from '@/dados/financeiro';
import { faixaDe, nomeFaixa, useMinhaAssinatura, type MinhaAssinatura } from '@/dados/precos';
import { mostrarData } from '@/dados/validar';
import { Cartao, Item, Selo } from '@/ui/Basicos';
import { Consulta } from '@/ui/Consulta';
import { SemPermissao } from '@/ui/Estados';
import { Pagina, Secao } from '@/ui/Pagina';
import { Texto } from '@/ui/Texto';

const alunos = (n: number) => `${n} ${n === 1 ? 'aluno ativo' : 'alunos ativos'}`;

function Conteudo({ a }: { a: MinhaAssinatura }) {
  const atual = faixaDe(a.faixas, a.base);
  const hoje = faixaDe(a.faixas, a.alunos);
  const porMes = a.valor === 0 ? 'Sem custo' : `${reais(a.valor)} por mês`;
  return (
    <>
      <Cartao>
        {a.demonstracao ? (
          <>
            <Texto variante="subtitulo">Academia de demonstração</Texto>
            <Texto cor="textoSuave">Ela não é cobrada. Abaixo, os preços de uma academia de verdade.</Texto>
          </>
        ) : (
          <>
            <Texto variante="subtitulo">{a.em_teste ? `Grátis até ${mostrarData(a.teste_ate)}` : porMes}</Texto>
            <Texto cor="textoSuave">
              {a.em_teste ? `Depois, ${a.valor === 0 ? 'continua sem custo' : porMes}, com a quantidade de alunos de hoje: ${a.alunos}.` : a.combinado ? `Valor combinado${a.combinado_ate ? ` até ${mostrarData(a.combinado_ate)}` : ''}.` : `A academia tem ${alunos(a.alunos)} hoje.`}
            </Texto>
            {!a.em_teste && !a.combinado && hoje > atual && <Texto>{`Se fechar dois meses seguidos assim, passa para ${reais(a.faixas[hoje].valor)} por mês.`}</Texto>}
          </>
        )}
      </Cartao>
      <Secao titulo="Preços" texto="Todas as funções em todas as faixas. Só contam alunos ativos: trancados e inativos ficam de fora.">
        <Cartao semPreenchimento>
          {a.faixas.map((f, i) => (
            <Item key={f.de} titulo={nomeFaixa(a.faixas, i)} detalhe={`${reais(f.valor)} por mês`} fim={!a.demonstracao && !a.combinado && i === atual ? <Selo titulo="Sua faixa" tom="sucesso" /> : undefined} ultimo={i === a.faixas.length - 1} />
          ))}
        </Cartao>
      </Secao>
      <Texto cor="textoSuave">A faixa só sobe depois de dois meses seguidos com mais alunos, e desce já no primeiro mês com menos. Cadastrar alunos nunca é bloqueado.</Texto>
    </>
  );
}

export default function PlanoDoSistema() {
  const router = useRouter();
  const { academia, ehDono } = useAcademia();
  const voltar = `/a/${academia.id}/ajustes`;
  const consulta = useMinhaAssinatura(academia.id, ehDono);
  if (Platform.OS !== 'web') return <Redirect href={voltar as Href} />;
  if (!ehDono) return <SemPermissao voltar={() => router.replace(voltar as Href)} />;
  return (
    <Pagina estreita titulo="Plano do sistema" voltarPara={voltar}>
      <Consulta consulta={consulta}>{(a) => <Conteudo a={a} />}</Consulta>
    </Pagina>
  );
}
