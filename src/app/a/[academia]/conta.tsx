import { useAcesso } from '@/dados/acesso';
import { MinhaConta } from '@/telas/MinhaConta';

export default function ContaNaAcademia() {
  const { data } = useAcesso();
  return data ? <MinhaConta acesso={data} /> : null;
}
