import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useAcademia } from '@/dados/Academia';
import { supabase } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { cnpjValido, formatarCnpj, limparCnpj, mascaraTelefone, telefoneValido } from '@/dados/validar';
import { TemaAcademia } from '@/tema/Tema';
import { espaco } from '@/tema/tokens';
import { Cartao } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { Consulta } from '@/ui/Consulta';
import { EscolhaCor } from '@/ui/EscolhaCor';
import { SemPermissao } from '@/ui/Estados';
import { Camera } from '@/ui/icones';
import { Marca } from '@/ui/Marca';
import { Pagina, Secao } from '@/ui/Pagina';
import { useAviso } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';
import { useQuery } from '@tanstack/react-query';

const TIPOS: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
type Dados = { nome: string; cidade: string; cnpj: string | null; telefone: string | null; cor: string };

function Logo() {
  const { academia } = useAcademia();
  const avisar = useAviso();
  const { executar, executando } = useAcao();

  const gravar = async (logo: string | null) => {
    const { error } = await supabase.from('academias').update({ logo }).eq('id', academia.id);
    if (error) throw error;
    // O arquivo antigo só sai depois que o novo já está valendo.
    if (academia.logo) await supabase.storage.from('marca').remove([academia.logo]);
  };
  const escolher = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, base64: false });
    if (r.canceled) return;
    const arquivo = await (await fetch(r.assets[0].uri)).arrayBuffer();
    const tipo = r.assets[0].mimeType ?? '';
    if (!TIPOS[tipo]) return avisar({ texto: 'Use uma imagem PNG, JPG ou WebP.', tom: 'perigo' });
    if (arquivo.byteLength > 2 * 1024 * 1024) return avisar({ texto: 'A imagem precisa ter até 2 MB.', tom: 'perigo' });
    await executar(
      async () => {
        const caminho = `${academia.id}/${Date.now()}.${TIPOS[tipo]}`;
        const { error } = await supabase.storage.from('marca').upload(caminho, arquivo, { contentType: tipo });
        if (error) throw error;
        await gravar(caminho);
      },
      { sucesso: 'Logo atualizada.' },
    );
  };
  return (
    <Cartao>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco.md }}>
        <Marca nome={academia.nome} logo={academia.logo} tamanho={80} />
        <View style={{ gap: espaco.xs, flexShrink: 1 }}>
          <Botao titulo={academia.logo ? 'Trocar logo' : 'Escolher logo'} icone={Camera} variante="secundario" carregando={executando} aoTocar={() => void escolher()} />
          {academia.logo && <Botao titulo="Remover logo" variante="discreto" desativado={executando} aoTocar={() => void executar(() => gravar(null), { sucesso: 'Logo removida.' })} />}
        </View>
      </View>
      <Texto variante="legenda" cor="textoSuave">
        PNG, JPG ou WebP, até 2 MB. Fica melhor quadrada.
      </Texto>
    </Cartao>
  );
}

function Formulario({ inicial }: { inicial: Dados }) {
  const { academia } = useAcademia();
  const { executar, executando } = useAcao();
  const [nome, setNome] = useState(inicial.nome);
  const [cidade, setCidade] = useState(inicial.cidade);
  const [cnpj, setCnpj] = useState(formatarCnpj(inicial.cnpj ?? ''));
  const [telefone, setTelefone] = useState(mascaraTelefone(inicial.telefone ?? ''));
  const [cor, setCor] = useState(inicial.cor);
  const [tentou, setTentou] = useState(false);
  const erroNome = nome.trim().length < 2 ? 'Informe o nome.' : undefined;
  const erroCidade = cidade.trim().length < 2 ? 'Informe a cidade.' : undefined;
  const erroCnpj = cnpj.trim() && !cnpjValido(cnpj) ? 'CNPJ inválido. Confira os números.' : undefined;
  const erroTelefone = telefoneValido(telefone) ? undefined : 'Informe o telefone com DDD.';

  const salvar = () => {
    setTentou(true);
    if (erroNome || erroCidade || erroTelefone || erroCnpj) return;
    void executar(
      async () => {
        const { error } = await supabase.from('academias').update({ nome: nome.trim(), cidade: cidade.trim(), telefone: telefone.replace(/\D/g, ''), cnpj: limparCnpj(cnpj) || null, cor }).eq('id', academia.id);
        if (error) throw error;
      },
      { sucesso: 'Identidade atualizada.' },
    );
  };
  return (
    <TemaAcademia cor={cor}>
      <Campo rotulo="Nome da academia" valor={nome} aoMudar={setNome} maxLength={80} erro={tentou ? erroNome : undefined} />
      <Campo rotulo="Cidade" valor={cidade} aoMudar={setCidade} maxLength={80} erro={tentou ? erroCidade : undefined} />
      <Campo rotulo="Telefone da academia" valor={telefone} aoMudar={(v) => setTelefone(mascaraTelefone(v))} inputMode="tel" ajuda="Com DDD. A administração do sistema usa para falar com você." erro={tentou ? erroTelefone : undefined} />
      <Campo rotulo="CNPJ (opcional)" valor={cnpj} aoMudar={setCnpj} maxLength={18} autoCapitalize="characters" erro={tentou ? erroCnpj : undefined} />
      <Secao titulo="Cor">
        <Cartao>
          <EscolhaCor cor={cor} aoMudar={setCor} />
        </Cartao>
      </Secao>
      <Botao titulo="Salvar" largo carregando={executando} aoTocar={salvar} />
    </TemaAcademia>
  );
}

export default function Identidade() {
  const router = useRouter();
  const { academia, pode } = useAcademia();
  const dados = useQuery({
    queryKey: ['academia', academia.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('academias').select('nome, cidade, telefone, cnpj, cor').eq('id', academia.id).single();
      if (error) throw error;
      return data as Dados;
    },
  });
  if (!pode('academia.editar')) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}`)} />;
  return (
    <Pagina estreita titulo="Identidade" voltarPara={`/a/${academia.id}/ajustes`}>
      <Logo />
      <Consulta consulta={dados}>{(d) => <Formulario inicial={d} />}</Consulta>
    </Pagina>
  );
}
