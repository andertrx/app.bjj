import { MinhaConta } from '@/telas/MinhaConta';
import { Porta } from '@/telas/Porta';

export default function Conta() {
  return <Porta>{(acesso) => <MinhaConta acesso={acesso} voltarPara="/inicio" notificacoes="/notificacoes" />}</Porta>;
}
