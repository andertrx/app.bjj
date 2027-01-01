import { useRouter } from 'expo-router';

import { useAcademia } from '@/dados/Academia';
import { PainelFamilia } from '@/telas/PainelFamilia';
import { useFormato } from '@/tema/Tema';
import { SemPermissao } from '@/ui/Estados';
import { Pagina } from '@/ui/Pagina';

/** Para quem é da equipe e também treina ou tem filhos treinando. */
export default function Familia() {
  const router = useRouter();
  const { academia, ehFamilia } = useAcademia();
  const celular = useFormato() === 'celular';
  if (!ehFamilia) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}`)} />;
  return (
    <Pagina titulo="Minha área" texto="Suas aulas e as de quem você acompanha." voltarPara={celular ? `/a/${academia.id}/ajustes` : undefined}>
      <PainelFamilia />
    </Pagina>
  );
}
