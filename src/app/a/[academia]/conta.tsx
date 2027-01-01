import { useAcademia } from '@/dados/Academia';
import { useAcesso } from '@/dados/acesso';
import { MinhaConta } from '@/telas/MinhaConta';

export default function ContaNaAcademia() {
  const { data } = useAcesso();
  const { academia } = useAcademia();
  return data ? <MinhaConta acesso={data} notificacoes={`/a/${academia.id}/notificacoes`} /> : null;
}
