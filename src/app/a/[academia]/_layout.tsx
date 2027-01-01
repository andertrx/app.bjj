import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { AcademiaProvider } from '@/dados/Academia';
import { Porta } from '@/telas/Porta';
import { TemaAcademia } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { GraduationCap, House, Settings, UserRound, Users } from '@/ui/icones';
import { Marca } from '@/ui/Marca';
import { Navegacao, type ItemMenu } from '@/ui/Navegacao';
import { Texto } from '@/ui/Texto';

export default function AreaAcademia() {
  const { academia: id } = useLocalSearchParams<{ academia: string }>();
  return (
    <Porta>
      {(acesso) => {
        const academia = acesso.academias.find((a) => a.id === id && a.situacao === 'ativa');
        if (!academia) return <Redirect href="/" />;
        const base = `/a/${id}`;
        const itens: ItemMenu[] = [
          { href: base, titulo: 'Início', icone: House, exato: true },
          ...(academia.permissoes.includes('alunos.ver') ? [{ href: `${base}/alunos`, titulo: 'Alunos', icone: GraduationCap }] : []),
          ...(academia.permissoes.includes('equipe.gerenciar') ? [{ href: `${base}/equipe`, titulo: 'Equipe', icone: Users }] : []),
          { href: `${base}/ajustes`, titulo: 'Ajustes', icone: Settings },
          { href: `${base}/conta`, titulo: 'Conta', icone: UserRound },
        ];
        return (
          <AcademiaProvider academia={academia}>
            <TemaAcademia cor={academia.cor}>
              <Navegacao
                itens={itens}
                topo={
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.sm, paddingHorizontal: espaco.xs, paddingBottom: espaco.lg }}>
                    <Marca nome={academia.nome} logo={academia.logo} tamanho={40} />
                    <Texto variante="destaque" numberOfLines={2} style={{ flex: 1 }}>
                      {academia.nome}
                    </Texto>
                  </View>
                }>
                <Stack screenOptions={{ headerShown: false, animation: 'none' }} />
              </Navegacao>
            </TemaAcademia>
          </AcademiaProvider>
        );
      }}
    </Porta>
  );
}
