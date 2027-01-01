import { useAcademia } from '@/dados/Academia';
import { Notificacoes } from '@/telas/Notificacoes';

export default function NotificacoesNaAcademia() {
  const { academia } = useAcademia();
  return <Notificacoes voltarPara={`/a/${academia.id}/conta`} />;
}
