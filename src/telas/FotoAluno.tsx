import { Image } from 'expo-image';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { escolherFoto, trocarFoto, useFoto } from '@/dados/arquivos';
import { useAcao } from '@/dados/useAcao';
import { useTema } from '@/tema/Tema';
import { espaco, raio } from '@/tema/tokens';
import { Avatar } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Camera } from '@/ui/icones';

export function FotoAluno({ nome, foto, tamanho = 44, corFaixa }: { nome: string; foto: string | null; tamanho?: number; corFaixa?: string }) {
  const url = useFoto(foto);
  const { cores } = useTema();
  if (!foto || !url) return <Avatar nome={nome} tamanho={tamanho} corFaixa={corFaixa} />;
  const imagem = <Image source={{ uri: url, cacheKey: foto }} accessibilityLabel={`Foto de ${nome}`} style={{ width: tamanho, height: tamanho, borderRadius: raio.md }} contentFit="cover" transition={0} />;
  if (!corFaixa) return imagem;
  return (
    <View>
      {imagem}
      <View aria-hidden style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 6, backgroundColor: corFaixa, borderTopWidth: 1, borderColor: cores.bordaControle, borderBottomLeftRadius: raio.md, borderBottomRightRadius: raio.md }} />
    </View>
  );
}

export function BotoesFoto({ aluno, foto }: { aluno: string; foto: string | null }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const trocar = async () => {
    let mudou = false;
    const ok = await executar(async () => {
      const nova = await escolherFoto();
      if (!nova) return;
      await trocarFoto(academia.id, aluno, nova);
      mudou = true;
    });
    return ok && mudou;
  };
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.xs }}>
      <Botao titulo={foto ? 'Trocar foto' : 'Colocar foto'} icone={Camera} variante="secundario" carregando={executando} aoTocar={() => void trocar()} />
      {foto && <Botao titulo="Remover foto" variante="discreto" desativado={executando} aoTocar={() => void executar(() => trocarFoto(academia.id, aluno, null), { sucesso: 'Foto removida.' })} />}
    </View>
  );
}
