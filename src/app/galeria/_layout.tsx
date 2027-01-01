import { Stack } from 'expo-router';

import { CircleDashed, Layers, Palette, RectangleEllipsis, Smartphone } from '@/ui/icones';
import { Navegacao } from '@/ui/Navegacao';

const itens = [
  { href: '/galeria', titulo: 'Base', icone: Palette, exato: true },
  { href: '/galeria/faixas', titulo: 'Faixas', icone: RectangleEllipsis },
  { href: '/galeria/pecas', titulo: 'Peças', icone: Layers },
  { href: '/galeria/estados', titulo: 'Estados', icone: CircleDashed },
  { href: '/galeria/telas', titulo: 'Telas', icone: Smartphone },
];

/** Referência do design system. Não aparece em nenhum menu do app. */
export default function Galeria() {
  return (
    <Navegacao itens={itens}>
      <Stack screenOptions={{ headerShown: false, animation: 'none' }} />
    </Navegacao>
  );
}
