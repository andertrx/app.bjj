import { useRouter, type Href } from 'expo-router';

import { useAcademia } from '@/dados/Academia';
import type { Permissao } from '@/dados/acesso';
import { useTema } from '@/tema/Tema';
import { Cartao, Item } from '@/ui/Basicos';
import { History, MapPin, Palette, ShieldCheck, type Icone } from '@/ui/icones';
import { Pagina } from '@/ui/Pagina';

const opcoes: { rota: string; titulo: string; detalhe: string; icone: Icone; permissao?: Permissao }[] = [
  { rota: 'identidade', titulo: 'Identidade', detalhe: 'Nome, logo, cor e CNPJ', icone: Palette, permissao: 'academia.editar' },
  { rota: 'unidades', titulo: 'Unidades', detalhe: 'Endereços da academia', icone: MapPin },
  { rota: 'permissoes', titulo: 'Permissões', detalhe: 'O que cada função pode fazer', icone: ShieldCheck, permissao: 'permissoes.gerenciar' },
  { rota: 'historico', titulo: 'Histórico de alterações', detalhe: 'Quem mudou o quê, e quando', icone: History, permissao: 'auditoria.ver' },
];

export default function Ajustes() {
  const router = useRouter();
  const { cores } = useTema();
  const { academia, pode } = useAcademia();
  const visiveis = opcoes.filter((o) => !o.permissao || pode(o.permissao));
  return (
    <Pagina titulo="Ajustes" texto={academia.nome}>
      <Cartao semPreenchimento>
        {visiveis.map((o, i) => (
          <Item key={o.rota} titulo={o.titulo} detalhe={o.detalhe} inicio={<o.icone size={24} color={cores.destaqueTexto} />} aoTocar={() => router.push(`/a/${academia.id}/ajustes/${o.rota}` as Href)} ultimo={i === visiveis.length - 1} />
        ))}
      </Cartao>
    </Pagina>
  );
}
