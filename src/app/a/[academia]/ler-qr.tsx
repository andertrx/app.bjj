import { useRouter, type Href } from 'expo-router';

import { useAcademia } from '@/dados/Academia';
import { LeitorQr } from '@/telas/LeitorQr';
import { Pagina } from '@/ui/Pagina';

export default function LerQr() {
  const router = useRouter();
  const { academia } = useAcademia();
  return (
    <Pagina estreita titulo="Ler o QR da aula" texto="Aponte para o código que está na tela da academia." voltarPara={`/a/${academia.id}`}>
      <LeitorQr aoLer={(codigo) => router.replace(`/checkin/${codigo}` as Href)} />
    </Pagina>
  );
}
