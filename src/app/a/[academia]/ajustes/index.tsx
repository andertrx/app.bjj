import { useRouter, type Href } from 'expo-router';
import { Platform } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { abreFinanceiro, type Permissao } from '@/dados/acesso';
import { useLojaAberta } from '@/dados/loja';
import { useEventos } from '@/dados/eventos';
import { useVideos } from '@/dados/videos';
import { useFormato, useTema } from '@/tema/Tema';
import { Cartao, Item } from '@/ui/Basicos';
import { Award, BellRing, CalendarCheck, ClipboardList, CreditCard, Gem, HeartHandshake, History, LayoutGrid, LifeBuoy, MapPin, Megaphone, Palette, PartyPopper, ShieldCheck, ShoppingBag, SquarePlay, Ticket, UserPlus, UserRound, Users, Wallet, type Icone } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';

const opcoes: { rota: string; titulo: string; detalhe: string; icone: Icone; permissao?: Permissao }[] = [
  { rota: 'identidade', titulo: 'Identidade', detalhe: 'Nome, logo, cor e CNPJ', icone: Palette, permissao: 'academia.editar' },
  { rota: 'unidades', titulo: 'Unidades', detalhe: 'Endereços da academia', icone: MapPin },
  { rota: 'feriados', titulo: 'Feriados e folgas', detalhe: 'Dias sem aula', icone: PartyPopper, permissao: 'turmas.gerenciar' },
  { rota: 'presenca', titulo: 'Presença', detalhe: 'Check-in, atraso e confirmação', icone: CalendarCheck, permissao: 'academia.editar' },
  { rota: 'graduacao', titulo: 'Faixas e exigências', detalhe: 'Esporte, cores e o que cada passo exige', icone: Award, permissao: 'graduacao.configurar' },
  { rota: 'retencao', titulo: 'Aviso de alunos em risco', detalhe: 'Dias sem treinar e mensagens prontas', icone: LifeBuoy, permissao: 'academia.editar' },
  { rota: 'interessados', titulo: 'Mensagens para interessados', detalhe: 'Convite, lembrete e retorno da experimental', icone: UserPlus, permissao: 'academia.editar' },
  { rota: 'lembretes', titulo: 'Lembretes', detalhe: 'Vencimentos, aulas e horário dos envios', icone: BellRing, permissao: 'academia.editar' },
  { rota: 'cobranca', titulo: 'Cobrança', detalhe: 'Pix, multa, juros e bloqueio', icone: Wallet, permissao: 'financeiro.planos' },
  { rota: 'asaas', titulo: 'Receber pelo app', detalhe: 'Pix, boleto e cartão pela sua conta do Asaas', icone: CreditCard, permissao: 'provedor.conectar' },
  { rota: 'loja', titulo: 'Loja no app', detalhe: 'Abrir para os alunos, prazo e recado', icone: ShoppingBag, permissao: 'loja.gerenciar' },
  { rota: 'permissoes', titulo: 'Permissões', detalhe: 'O que cada função pode fazer', icone: ShieldCheck, permissao: 'permissoes.gerenciar' },
  { rota: 'historico', titulo: 'Histórico de alterações', detalhe: 'Quem mudou o quê, e quando', icone: History, permissao: 'auditoria.ver' },
];
const eventos: (typeof opcoes)[number] = { rota: '../eventos', titulo: 'Eventos', detalhe: 'Seminários, encontros e competições', icone: Ticket };
const videos: (typeof opcoes)[number] = { rota: '../videos', titulo: 'Vídeos', detalhe: 'Aulas para estudar, por nível', icone: SquarePlay };
/** No celular, estas telas não têm aba própria. */
const soCelular: typeof opcoes = [
  { rota: '../interessados', titulo: 'Interessados', detalhe: 'Quem procurou a academia e a aula experimental', icone: UserPlus, permissao: 'interessados.gerenciar' },
  { rota: '../matriculas', titulo: 'Matrículas', detalhe: 'Link da academia e pedidos recebidos', icone: ClipboardList, permissao: 'alunos.editar' },
  { rota: '../vendas', titulo: 'Loja', detalhe: 'Pedidos, vendas, produtos e estoque', icone: ShoppingBag, permissao: 'loja.vender' },
  { rota: '../retencao', titulo: 'Alunos em risco', detalhe: 'Quem parou de treinar e os contatos', icone: LifeBuoy, permissao: 'retencao.ver' },
  { rota: '../comunicados', titulo: 'Comunicados', detalhe: 'Avise alunos e equipe', icone: Megaphone, permissao: 'comunicados.enviar' },
  { rota: '../equipe', titulo: 'Equipe', detalhe: 'Pessoas, funções e convites', icone: Users, permissao: 'equipe.gerenciar' },
  { rota: '../conta', titulo: 'Minha conta', detalhe: 'Senha, aparência e seus dados', icone: UserRound },
];

/** Só no site: nas lojas, preço de assinatura dentro do app tem regras próprias. */
const plano: (typeof opcoes)[number] = { rota: 'plano', titulo: 'Plano do sistema', detalhe: 'Quanto a academia paga e por quê', icone: Gem };
const minhaArea: (typeof opcoes)[number] = { rota: '../familia', titulo: 'Minha área', detalhe: 'Suas aulas e as de quem você acompanha', icone: HeartHandshake };
const meusPagamentos: (typeof opcoes)[number] = { rota: '../pagamentos', titulo: 'Meus pagamentos', detalhe: 'Cobranças no seu nome', icone: Wallet };
const comprar: (typeof opcoes)[number] = { rota: '../loja', titulo: 'Comprar na loja', detalhe: 'Para você e quem você acompanha', icone: ShoppingBag };

export default function Ajustes() {
  const router = useRouter();
  const { cores } = useTema();
  const { academia, peca, pode, ehFamilia, ehDono } = useAcademia();
  const celular = useFormato() === 'celular';
  const lojaAberta = useLojaAberta(academia.id, ehFamilia);
  const temEventos = (useEventos(academia.id).data?.length ?? 0) > 0;
  const temVideos = (useVideos(academia.id).data?.videos.length ?? 0) > 0;
  // O que não coube na barra depende da função; a ordem de preferência é a mesma do menu.
  const veFinanceiro = abreFinanceiro(pode);
  const semAba: typeof opcoes = [
    ...(veFinanceiro || pode('graduacao.registrar') ? [{ rota: '../turmas', titulo: 'Turmas', detalhe: 'Horários, vagas e alunos de cada turma', icone: LayoutGrid }] : []),
    ...(veFinanceiro || !pode('graduacao.registrar') ? [{ rota: '../graduacao', titulo: 'Graduação', detalhe: 'Quem está apto e quem está perto', icone: Award, permissao: 'graduacao.ver' as const }] : []),
  ];
  const visiveis = [...(ehFamilia ? [...(celular ? [minhaArea] : []), meusPagamentos, ...(lojaAberta ? [comprar] : [])] : []), ...(celular ? [...semAba, ...(temEventos || pode('eventos.publicar') ? [eventos] : []), ...(temVideos || pode('videos.publicar') ? [videos] : []), ...soCelular] : []), ...opcoes, ...(ehDono && Platform.OS === 'web' ? [plano] : [])].filter((o) => !o.permissao || pode(o.permissao));
  return (
    <Pagina titulo={celular ? 'Mais' : 'Ajustes'} texto={academia.nome}>
      <Cartao semPreenchimento>
        {visiveis.map((o, i) => (
          <Item key={o.rota} titulo={peca(o.titulo)} detalhe={o.detalhe} inicio={<o.icone size={24} color={cores.destaqueTexto} />} aoTocar={() => router.push((o.rota.startsWith('../') ? `/a/${academia.id}/${o.rota.slice(3)}` : `/a/${academia.id}/ajustes/${o.rota}`) as Href)} ultimo={i === visiveis.length - 1} />
        ))}
      </Cartao>
    </Pagina>
  );
}
