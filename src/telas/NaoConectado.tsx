import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { useTema } from '@/tema/Tema';
import { Mensagem } from '@/ui/Estados';
import { Settings } from '@/ui/icones';

/** Aparece quando o endereço ainda não foi ligado a um banco de dados. */
export function NaoConectado() {
  const { cores } = useTema();
  const router = useRouter();
  return (
    <View style={{ flex: 1, justifyContent: 'center', backgroundColor: cores.fundo }}>
      <Mensagem
        icone={Settings}
        titulo="Sistema ainda não conectado"
        texto="Falta ligar este endereço ao banco de dados. Enquanto isso, dá para ver o visual com dados de demonstração."
        acao={{ titulo: 'Ver demonstração', aoTocar: () => router.push('/galeria') }}
      />
    </View>
  );
}
