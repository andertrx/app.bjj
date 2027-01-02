import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { useTema } from '@/tema/Tema';
import { Mensagem } from '@/ui/Estados';
import { Search } from '@/ui/icones';

export default function NaoEncontrada() {
  const { cores } = useTema();
  const router = useRouter();
  return (
    <View style={{ flex: 1, justifyContent: 'center', backgroundColor: cores.fundo }}>
      <Mensagem icone={Search} titulo="Página não encontrada" texto="O endereço pode estar errado ou ter mudado." acao={{ titulo: 'Ir para o início', aoTocar: () => router.replace('/inicio') }} />
    </View>
  );
}
