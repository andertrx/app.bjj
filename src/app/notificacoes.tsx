import { Notificacoes } from '@/telas/Notificacoes';
import { Porta } from '@/telas/Porta';

export default function NotificacoesDaConta() {
  return <Porta>{() => <Notificacoes voltarPara="/conta" />}</Porta>;
}
