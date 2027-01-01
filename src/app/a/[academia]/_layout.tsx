import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { AcademiaProvider } from '@/dados/Academia';
import { daEquipe, daFamilia, type Permissao } from '@/dados/acesso';
import { abreFinanceiro, useAcesso, useRegistrarAcesso } from '@/dados/acesso';
import { useLojaAberta } from '@/dados/loja';
import { useEventos } from '@/dados/eventos';
import { useVideos } from '@/dados/videos';
import { EnvioChamadas } from '@/telas/EnvioChamadas';
import { Porta } from '@/telas/Porta';
import { TemaAcademia, useFormato } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Award, Bell, CalendarDays, ClipboardList, Ellipsis, GraduationCap, HeartHandshake, House, LayoutGrid, LifeBuoy, Megaphone, Settings, ShoppingBag, SquarePlay, Ticket, UserRound, Users, Wallet } from '@/ui/icones';
import { Marca } from '@/ui/Marca';
import { Navegacao, type ItemMenu } from '@/ui/Navegacao';
import { Texto } from '@/ui/Texto';

export default function AreaAcademia() {
  const { academia: id } = useLocalSearchParams<{ academia: string }>();
  const celular = useFormato() === 'celular';
  const meu = useAcesso().data?.academias.find((a) => a.id === id && a.situacao === 'ativa');
  const lojaAberta = useLojaAberta(id, Boolean(meu && daFamilia(meu.papeis)));
  useRegistrarAcesso(id, Boolean(meu));
  const temEventos = (useEventos(id, Boolean(meu)).data?.length ?? 0) > 0;
  const temVideos = (useVideos(id, Boolean(meu)).data?.videos.length ?? 0) > 0;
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
        const veFinanceiro = abreFinanceiro(pode);
        const conta = { href: `${base}/conta`, titulo: 'Conta', icone: UserRound, tambem: [`${base}/notificacoes`] };
        const familia = daFamilia(academia.papeis) ? [{ href: `${base}/familia`, titulo: 'Minha área', icone: HeartHandshake }] : [];
        const avisos = { href: `${base}/avisos`, titulo: 'Avisos', icone: Bell };
        const comunicados = pode('comunicados.enviar') ? [{ href: `${base}/comunicados`, titulo: 'Comunicados', icone: Megaphone }] : [];
        const retencao = pode('retencao.ver') ? [{ href: `${base}/retencao`, titulo: 'Em risco', icone: LifeBuoy }] : [];
        const matriculas = pode('alunos.editar') ? [{ href: `${base}/matriculas`, titulo: 'Matrículas', icone: ClipboardList }] : [];
        const loja = pode('loja.vender') || pode('loja.gerenciar') ? [{ href: `${base}/vendas`, titulo: 'Loja', icone: ShoppingBag, tambem: daFamilia(academia.papeis) ? undefined : [`${base}/loja`] }] : [];
        const videos = temVideos || pode('videos.publicar') ? [{ href: `${base}/videos`, titulo: 'Vídeos', icone: SquarePlay }] : [];
        const eventos = temEventos || pode('eventos.publicar') ? [{ href: `${base}/eventos`, titulo: 'Eventos', icone: Ticket }] : [];
        const daCasa: ItemMenu[] = [
          { href: base, titulo: 'Início', icone: House, exato: true, tambem: [`${base}/familia`, ...(celular ? [avisos.href, `${base}/videos`, `${base}/eventos`] : [])] },
          { href: `${base}/agenda`, titulo: 'Agenda', icone: CalendarDays, tambem: [`${base}/ler-qr`] },
          { href: `${base}/pagamentos`, titulo: 'Pagamentos', icone: Wallet },
          ...(lojaAberta ? [{ href: `${base}/loja`, titulo: 'Loja', icone: ShoppingBag }] : []),
          ...(celular ? [] : [...eventos, ...videos, avisos]),
          conta,
        ];
        const aba = veFinanceiro ? financeiro : pode('graduacao.registrar') ? graduacao : turmas;
        const itens: ItemMenu[] = !daEquipe(academia.papeis) ? daCasa : [
          { href: base, titulo: 'Início', icone: House, exato: true, tambem: celular ? [avisos.href] : undefined },
          { href: `${base}/agenda`, titulo: 'Agenda', icone: CalendarDays, tambem: [`${base}/chamada`, `${base}/presencas`] },
          ...(pode('alunos.ver') || academia.papeis.includes('professor') ? [{ href: `${base}/alunos`, titulo: 'Alunos', icone: GraduationCap, tambem: celular ? [`${base}/matriculas`] : undefined }] : []),
          // No celular cabem poucas abas: o resto fica em Mais.
          ...(celular
            ? [aba, { href: `${base}/ajustes`, titulo: 'Mais', icone: Ellipsis, tambem: [turmas, graduacao, financeiro].map((x) => x.href).filter((h) => h !== aba.href).concat(`${base}/eventos`, `${base}/videos`, `${base}/vendas`, `${base}/loja`, `${base}/retencao`, `${base}/comunicados`, `${base}/equipe`, `${base}/familia`, `${base}/pagamentos`, conta.href) }]
            : [...matriculas, turmas, ...(pode('graduacao.ver') ? [graduacao] : []), ...(veFinanceiro ? [financeiro] : []), ...loja, ...eventos, ...videos, ...retencao, ...comunicados, ...equipe, ...familia, avisos, { href: `${base}/ajustes`, titulo: 'Ajustes', icone: Settings }, conta]),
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
