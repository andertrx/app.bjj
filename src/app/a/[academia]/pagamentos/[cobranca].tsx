import { useLocalSearchParams } from 'expo-router';

import { TelaCobranca } from '@/telas/Cobranca';

export default function CobrancaDaFamilia() {
  const { academia, cobranca } = useLocalSearchParams<{ academia: string; cobranca: string }>();
  return <TelaCobranca id={cobranca} voltarPara={`/a/${academia}/pagamentos`} />;
}
