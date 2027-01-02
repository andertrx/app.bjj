import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { aberta, nomeCobranca, quando, reais, total, type ResumoCobranca, type SituacaoCobranca } from '@/dados/financeiro';
import { Item, Selo, type Tom } from '@/ui/Basicos';
import { Texto } from '@/ui/Texto';

const tom: Record<SituacaoCobranca, Tom> = { aberta: 'info', atrasada: 'perigo', paga: 'sucesso', cancelada: 'neutro', estornada_parcial: 'alerta', estornada: 'neutro', contestada: 'alerta' };
export const SeloCobranca = ({ c }: { c: ResumoCobranca }) => (c.comprovante ? <Selo titulo="Em análise" tom="alerta" /> : <Selo titulo={nomeCobranca[c.situacao]} tom={tom[c.situacao]} />);

/** `quem`: a equipe lê o nome de quem paga; a família lê o que está pagando. */
export function LinhaCobranca({ c, base, quem, ultimo, aoAbrir }: { c: ResumoCobranca; base?: string; quem: boolean; ultimo: boolean; /** No lugar de `base`, quando abrir exige algo antes. */ aoAbrir?: () => void }) {
  const router = useRouter();
  const alunos = c.alunos.join(', ');
  return (
    <Item
      titulo={quem ? c.pagador : `${c.descricao}`}
      detalhe={`${quem ? `${alunos === c.pagador ? '' : `${alunos}. `}${c.descricao}` : alunos}. ${quando(c)}`}
      fim={
        <View style={{ alignItems: 'flex-end', gap: 2, maxWidth: 170 }}>
          <Texto variante="destaque">{reais(aberta(c) ? total(c) : c.valor)}</Texto>
          <SeloCobranca c={c} />
        </View>
      }
      aoTocar={aoAbrir ?? (() => router.push(`${base}/${c.id}` as Href))}
      ultimo={ultimo}
    />
  );
}
