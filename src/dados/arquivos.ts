import { useQuery } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Linking, Platform } from 'react-native';

import { chamar, supabase } from './supabase';

const TIPOS: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'application/pdf': 'pdf' };
const LIMITE = 10 * 1024 * 1024;
export type Arquivo = { dados: ArrayBuffer; tipo: string; nome: string };
const recusar = (message: string) => ({ code: 'P0001', message });

async function ler(uri: string, tipo: string, nome: string): Promise<Arquivo> {
  if (!TIPOS[tipo]) throw recusar('Use uma foto (JPG, PNG ou WebP) ou um PDF.');
  const dados = await (await fetch(uri)).arrayBuffer();
  if (dados.byteLength > LIMITE) throw recusar('O arquivo precisa ter até 10 MB.');
  return { dados, tipo, nome };
}
/** Nulo: a pessoa desistiu. */
export async function escolherFoto(): Promise<Arquivo | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: Platform.OS !== 'web', aspect: [1, 1] });
  return r.canceled ? null : ler(r.assets[0].uri, r.assets[0].mimeType ?? '', 'foto');
}
export async function escolherDocumento(): Promise<Arquivo | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: Object.keys(TIPOS), copyToCacheDirectory: true });
  return r.canceled ? null : ler(r.assets[0].uri, r.assets[0].mimeType ?? '', r.assets[0].name);
}
export async function escolherPlanilha(): Promise<{ bytes: Uint8Array; nome: string } | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: Platform.OS === 'web' ? ['.csv', '.xlsx'] : '*/*', copyToCacheDirectory: true });
  if (r.canceled) return null;
  const dados = await (await fetch(r.assets[0].uri)).arrayBuffer();
  if (dados.byteLength > LIMITE) throw recusar('A planilha precisa ter até 10 MB.');
  return { bytes: new Uint8Array(dados), nome: r.assets[0].name };
}

type Balde = 'alunos' | 'comprovantes' | 'despesas';
const balde = (nome: Balde = 'alunos') => supabase.storage.from(nome);
async function enviar(academia: string, aluno: string, prefixo: 'foto' | 'doc', a: Arquivo): Promise<string> {
  const sorteio = Math.random().toString(36).slice(2, 10);
  const caminho = `${academia}/${aluno}/${prefixo}-${Date.now()}-${sorteio}.${TIPOS[a.tipo]}`;
  const { error } = await balde().upload(caminho, a.dados, { contentType: a.tipo });
  if (error) throw error;
  return caminho;
}
export async function removerArquivos(caminhos: string[]) {
  if (caminhos.length === 0) return;
  const { error } = await balde().remove(caminhos);
  if (error) throw error;
}

export async function trocarFoto(academia: string, aluno: string, foto: Arquivo | null) {
  const novo = foto && (await enviar(academia, aluno, 'foto', foto));
  const antiga = await chamar<string | null>('gravar_foto', { p_aluno: aluno, p_arquivo: novo });
  if (antiga) await removerArquivos([antiga]);
}
export async function guardarDocumento(academia: string, aluno: string, a: Arquivo, tipo: string, nome: string, validade: string | null) {
  const caminho = await enviar(academia, aluno, 'doc', a);
  try {
    await chamar('registrar_documento', { p_aluno: aluno, p_arquivo: caminho, p_tipo: tipo, p_nome: nome, p_validade: validade });
  } catch (e) {
    await removerArquivos([caminho]).catch(() => undefined);
    throw e;
  }
}
/** O servidor só apaga o registro depois que o arquivo saiu. */
export async function apagarDocumento(id: string) {
  const caminho = await chamar<string | null>('apagar_documento', { p_documento: id });
  if (!caminho) return;
  await removerArquivos([caminho]);
  await chamar('apagar_documento', { p_documento: id });
}
async function abrirArquivo(nome: Balde, achar: () => Promise<string>) {
  // A aba precisa nascer no toque; depois da espera, o navegador bloqueia.
  const aba = Platform.OS === 'web' ? window.open('', '_blank') : null;
  try {
    const caminho = await achar();
    const { data, error } = await balde(nome).createSignedUrl(caminho, 60);
    if (error) throw error;
    if (Platform.OS !== 'web') await Linking.openURL(data.signedUrl);
    else if (aba) aba.location.href = data.signedUrl;
    else window.location.assign(data.signedUrl);
  } catch (e) {
    aba?.close();
    throw e;
  }
}
export const abrirDocumento = (id: string) => abrirArquivo('alunos', () => chamar<string>('abrir_documento', { p_documento: id }));
export const abrirComprovante = (caminho: string) => abrirArquivo('comprovantes', () => Promise.resolve(caminho));
export async function enviarComprovante(academia: string, cobranca: string, a: Arquivo) {
  const caminho = `${academia}/${cobranca}/comprovante-${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${TIPOS[a.tipo]}`;
  const { error } = await balde('comprovantes').upload(caminho, a.dados, { contentType: a.tipo });
  if (error) throw error;
  try {
    await chamar('enviar_comprovante', { p_cobranca: cobranca, p_arquivo: caminho });
  } catch (e) {
    await balde('comprovantes').remove([caminho]).catch(() => undefined);
    throw e;
  }
}
export const abrirAnexo = (caminho: string) => abrirArquivo('despesas', () => Promise.resolve(caminho));
export async function anexarDespesa(academia: string, despesa: string, a: Arquivo) {
  const caminho = `${academia}/${despesa}/anexo-${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${TIPOS[a.tipo]}`;
  const { error } = await balde('despesas').upload(caminho, a.dados, { contentType: a.tipo });
  if (error) throw error;
  let sobra: string | null = caminho;
  try {
    sobra = await chamar<string | null>('anexar_despesa', { p_despesa: despesa, p_arquivo: caminho });
  } finally {
    if (sobra) await balde('despesas').remove([sobra]).catch(() => undefined);
  }
}
/** Apaga arquivos e depois os dados pessoais do aluno. */
export async function excluirDadosAluno(aluno: string) {
  const arquivos = await chamar<string[]>('excluir_dados_aluno', { p_aluno: aluno });
  if (arquivos.length === 0) return;
  await removerArquivos(arquivos);
  const sobra = await chamar<string[]>('excluir_dados_aluno', { p_aluno: aluno });
  if (sobra.length > 0) throw recusar('Alguns arquivos não foram apagados. Tente de novo.');
}

export function useFoto(caminho: string | null | undefined) {
  return useQuery({
    queryKey: ['foto', caminho],
    enabled: Boolean(caminho),
    staleTime: 50 * 60_000,
    queryFn: async () => {
      const { data, error } = await balde().createSignedUrl(caminho!, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
  }).data;
}

/** Na web baixa um arquivo; no celular abre o menu de compartilhar. */
export async function salvarTexto(nome: string, texto: string, tipo: string) {
  if (Platform.OS !== 'web') {
    const arquivo = new File(Paths.cache, nome);
    if (arquivo.exists) arquivo.delete();
    arquivo.create();
    arquivo.write(texto);
    return Sharing.shareAsync(arquivo.uri, { mimeType: tipo });
  }
  const url = URL.createObjectURL(new Blob([texto], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}
