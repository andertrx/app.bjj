import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { espaco } from '@/tema/tokens';
import { Botao } from '@/ui/Botao';
import { Texto } from '@/ui/Texto';

/** Documento em partes: "## " abre um título e "- " um item de lista. */
export function TextoLegal({ texto }: { texto: string }) {
  const partes: (string | string[])[] = [];
  for (const l of texto.split('\n').filter((x) => x.trim())) {
    const ultima = partes[partes.length - 1];
    if (!l.startsWith('- ')) partes.push(l);
    else if (Array.isArray(ultima)) ultima.push(l.slice(2));
    else partes.push([l.slice(2)]);
  }
  return (
    <View style={{ gap: espaco.sm, maxWidth: 680 }}>
      {partes.map((p, i) =>
        Array.isArray(p) ? (
          <View key={i} role="list" style={{ gap: espaco.sm }}>
            {p.map((item) => (
              <View key={item} role="listitem" style={{ flexDirection: 'row', gap: espaco.xs }}>
                <Texto aria-hidden>•</Texto>
                <Texto style={{ flex: 1 }}>{item}</Texto>
              </View>
            ))}
          </View>
        ) : p.startsWith('## ') ? (
          <Texto key={i} variante="subtitulo" style={{ marginTop: espaco.sm }}>
            {p.slice(3)}
          </Texto>
        ) : (
          <Texto key={i}>{p}</Texto>
        ),
      )}
    </View>
  );
}

export function LinksLegais() {
  const router = useRouter();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>
      <Botao titulo="Termos de uso" variante="discreto" aoTocar={() => router.push('/documentos/uso' as Href)} />
      <Botao titulo="Privacidade" variante="discreto" aoTocar={() => router.push('/documentos/privacidade' as Href)} />
    </View>
  );
}
