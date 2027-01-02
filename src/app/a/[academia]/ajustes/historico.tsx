import { useInfiniteQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';

import { useAcademia } from '@/dados/Academia';
import { usePermissoes } from '@/dados/consultas';
import { mensagemDoErro } from '@/dados/erros';
import { descrever, type Registro } from '@/dados/historico';
import { chamar } from '@/dados/supabase';
import { Cartao, Item } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { CarregandoLista, Mensagem, SemPermissao } from '@/ui/Estados';
import { CircleAlert } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';

const quando = (d: string) => new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function Historico() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const permissoes = usePermissoes(academia.id);
  const registros = useInfiniteQuery({
    queryKey: ['historico', academia.id],
    enabled: pode('auditoria.ver'),
    initialPageParam: null as number | null,
    queryFn: ({ pageParam }) => chamar<Registro[]>('ver_auditoria', { p_academia: academia.id, p_antes_de: pageParam }),
    getNextPageParam: (pagina) => (pagina.length === 50 ? pagina[49].id : undefined),
  });
  if (!pode('auditoria.ver')) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}`)} />;

  const titulos = Object.fromEntries((permissoes.data?.catalogo ?? []).map((c) => [c.codigo, c.titulo]));
  const lista = registros.data?.pages.flat();
  return (
    <Pagina titulo="Histórico de alterações" texto="Estes registros não podem ser editados nem apagados, por ninguém." voltarPara={`/a/${academia.id}/ajustes`}>
      <Cartao semPreenchimento>
        {!lista && registros.error && <Mensagem icone={CircleAlert} titulo="Não foi possível carregar" texto={mensagemDoErro(registros.error)} acao={{ titulo: 'Tentar de novo', aoTocar: () => void registros.refetch() }} />}
        {!lista && !registros.error && <CarregandoLista linhas={5} />}
        {lista?.map((r, i) => <Item key={r.id} titulo={descrever(r, titulos, academia.esporte)} detalhe={`${r.quem}, ${quando(r.criado_em)}`} ultimo={i === lista.length - 1} />)}
      </Cartao>
      {registros.hasNextPage && <Botao titulo="Ver mais antigos" variante="secundario" largo carregando={registros.isFetchingNextPage} aoTocar={() => void registros.fetchNextPage()} />}
    </Pagina>
  );
}
