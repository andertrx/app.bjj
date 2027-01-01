import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { AcademiaProvider } from '@/dados/Academia';
import { daEquipe, daFamilia, type Permissao } from '@/dados/acesso';
import { EnvioChamadas } from '@/telas/EnvioChamadas';
import { Porta } from '@/telas/Porta';
import { TemaAcademia, useFormato } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Award, CalendarDays, ClipboardList, Ellipsis, GraduationCap, HeartHandshake, House, LayoutGrid, Settings, UserRound, Users, Wallet } from '@/ui/icones';
import { Marca } from '@/ui/Marca';
import { Navegacao, type ItemMenu } from '@/ui/Navegacao';
import { Texto } from '@/ui/Texto';

export default function AreaAcademia() {
  const { academia: id } = useLocalSearchParams<{ academia: string }>();
  const celular = useFormato() === 'celular';
  return (
    <Porta>
      {(acesso) => {
        const academia = acesso.academias.find((a) => a.id === id && a.situacao === 'ativa');
        if (!academia) return <Redirect href="/" />;
        const base = `/a/${id}`;
        const pode = (p: Permissao) => academia.permissoes.includes(p);
        const equipe = pode('equipe.gerenciar') ? [{ href: `${base}/equipe`, titulo: 'Equipe', icone: Users }] : [];
        const turmas = { href: `${base}/turmas`, titulo: 'Turmas', icone: LayoutGrid };
        const graduacao = { href: `${base}/graduacao`, titulo: 'Graduação', icone: Award };
        const financeiro = { href: `${base}/financeiro`, titulo: 'Financeiro', icone: Wallet };
        const veFinanceiro = pode('cobrancas.ver') || pode('financeiro.ver');
        const conta = { href: `${base}/conta`, titulo: 'Conta', icone: UserRound };
        const familia = daFamilia(academia.papeis) ? [{ href: `${base}/familia`, titulo: 'Minha área', icone: HeartHandshake }] : [];
        const matriculas = pode('alunos.editar') ? [{ href: `${base}/matriculas`, titulo: 'Matrículas', icone: ClipboardList }] : [];
        const daCasa: ItemMenu[] = [
          { href: base, titulo: 'Início', icone: House, exato: true, tambem: [`${base}/familia`] },
          { href: `${base}/agenda`, titulo: 'Agenda', icone: CalendarDays, tambem: [`${base}/ler-qr`] },
          { href: `${base}/pagamentos`, titulo: 'Pagamentos', icone: Wallet },
          conta,
        ];
        const aba = veFinanceiro ? financeiro : pode('graduacao.registrar') ? graduacao : turmas;
        const itens: ItemMenu[] = !daEquipe(academia.papeis) ? daCasa : [
          { href: base, titulo: 'Início', icone: House, exato: true },
          { href: `${base}/agenda`, titulo: 'Agenda', icone: CalendarDays, tambem: [`${base}/chamada`, `${base}/presencas`] },
          ...(pode('alunos.ver') || academia.papeis.includes('professor') ? [{ href: `${base}/alunos`, titulo: 'Alunos', icone: GraduationCap, tambem: celular ? [`${base}/matriculas`] : undefined }] : []),
          // No celular cabem poucas abas: o resto fica em Mais.
          ...(celular
            ? [aba, { href: `${base}/ajustes`, titulo: 'Mais', icone: Ellipsis, tambem: [turmas, graduacao, financeiro].map((x) => x.href).filter((h) => h !== aba.href).concat(`${base}/equipe`, `${base}/familia`, `${base}/pagamentos`, conta.href) }]
            : [...matriculas, turmas, ...(pode('graduacao.ver') ? [graduacao] : []), ...(veFinanceiro ? [financeiro] : []), ...equipe, ...familia, { href: `${base}/ajustes`, titulo: 'Ajustes', icone: Settings }, conta]),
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
                <EnvioChamadas />
                <Stack screenOptions={{ headerShown: false, animation: 'none' }} />
              </Navegacao>
            </TemaAcademia>
          </AcademiaProvider>
        );
      }}
    </Porta>
  );
}
