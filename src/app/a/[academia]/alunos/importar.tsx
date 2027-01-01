import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';

import { useAcademia } from '@/dados/Academia';
import { escolherPlanilha, salvarTexto } from '@/dados/arquivos';
import { lerCsv, lerPlanilha, MODELO, montarLinhas, type Planilha } from '@/dados/planilha';
import { chamar } from '@/dados/supabase';
import { useAcao } from '@/dados/useAcao';
import { mostrarData } from '@/dados/validar';
import { Cartao, Item } from '@/ui/Basicos';
import { Botao } from '@/ui/Botao';
import { Campo } from '@/ui/Campo';
import { SemPermissao } from '@/ui/Estados';
import { Download, FileUp } from '@/ui/icones';
import { Pagina, Secao } from '@/ui/Pagina';
import { useAviso } from '@/ui/Sobreposicao';
import { Texto } from '@/ui/Texto';

type Resultado = { total: number; erros: { linha: number; mensagem: string }[]; gravado: boolean };
const MOSTRAR = 20;

export default function Importar() {
  const router = useRouter();
  const avisar = useAviso();
  const { academia, pode } = useAcademia();
  const { executar, executando } = useAcao();
  const [colado, setColado] = useState('');
  const [planilha, setPlanilha] = useState<Planilha | null>(null);
  const [previa, setPrevia] = useState<Resultado | null>(null);
  const [erro, setErro] = useState<string>();
  const base = `/a/${academia.id}/alunos`;
  if (!pode('alunos.editar')) return <SemPermissao voltar={() => router.replace(`/a/${academia.id}`)} />;

  const importar = (p: Planilha, p_gravar: boolean) => chamar<Resultado>('importar_alunos', { p_academia: academia.id, p_linhas: p.linhas, p_gravar });
  const conferir = (ler: () => Promise<Planilha | null>) =>
    executar(
      async () => {
        setErro(undefined);
        const p = await ler();
        if (!p) return;
        const r = await importar(p, false);
        setPlanilha(p);
        setPrevia(r);
      },
      { aoErro: setErro },
    );
  const gravar = async () => {
    if (!planilha) return;
    let r: Resultado | null = null;
    const ok = await executar(async () => (r = await importar(planilha, true)), { aoErro: setErro });
    if (!ok || !r) return;
    const { gravado, total } = r as Resultado;
    if (!gravado) return setPrevia(r);
    avisar({ texto: total === 1 ? '1 aluno importado.' : `${total} alunos importados.` });
    router.replace(base as Href);
  };
  const recomecar = () => {
    setPlanilha(null);
    setPrevia(null);
    setErro(undefined);
  };

  return (
    <Pagina estreita titulo="Importar alunos" texto="Traga sua lista do Excel, do Google Planilhas ou de outro sistema." voltarPara={base}>
      {!planilha || !previa ? (
        <>
          <Cartao>
            <Texto variante="destaque">1. Monte a planilha</Texto>
            <Texto cor="textoSuave">A primeira linha traz os nomes das colunas. Nome completo e Nascimento são obrigatórios; menores de 18 anos precisam do responsável e do telefone dele.</Texto>
            <Botao titulo="Baixar o modelo" icone={Download} variante="secundario" largo aoTocar={() => void salvarTexto('modelo-alunos.csv', MODELO, 'text/csv')} />
          </Cartao>
          <Cartao>
            <Texto variante="destaque">2. Envie o arquivo ou cole as linhas</Texto>
            <Botao
              titulo="Escolher planilha"
              icone={FileUp}
              largo
              carregando={executando}
              aoTocar={() =>
                void conferir(async () => {
                  const a = await escolherPlanilha();
                  return a && lerPlanilha(a.bytes);
                })
              }
            />
            <Texto variante="legenda" cor="textoSuave">
              Excel (.xlsx) ou CSV, até 500 alunos por vez.
            </Texto>
            <Campo rotulo="Ou cole aqui, com a linha dos nomes das colunas" valor={colado} aoMudar={setColado} multiline numberOfLines={4} autoCorrect={false} />
            {colado.trim() !== '' && <Botao titulo="Conferir o que colei" variante="secundario" largo carregando={executando} aoTocar={() => void conferir(async () => montarLinhas(lerCsv(colado)))} />}
          </Cartao>
          {erro && (
            <Texto cor="perigo" role="alert">
              {erro}
            </Texto>
          )}
          <Texto variante="legenda" cor="textoSuave">
            Importe só dados que a academia já tem e pode usar. Dados de saúde não entram aqui: cada aluno ou responsável responde no próprio acesso.
          </Texto>
        </>
      ) : (
        <>
          <Cartao>
            <Texto variante="subtitulo">
              {previa.erros.length === 0 ? `${previa.total} ${previa.total === 1 ? 'aluno pronto' : 'alunos prontos'} para importar` : `${previa.erros.length} ${previa.erros.length === 1 ? 'linha precisa' : 'linhas precisam'} de correção`}
            </Texto>
            <Texto cor="textoSuave">{previa.erros.length === 0 ? 'Nada foi gravado ainda. Confira abaixo e confirme.' : 'Nada foi gravado. Corrija na planilha e envie de novo.'}</Texto>
            {planilha.ignoradas.length > 0 && <Texto cor="textoSuave">Colunas que não serão usadas: {planilha.ignoradas.join(', ')}.</Texto>}
            {erro && (
              <Texto cor="perigo" role="alert">
                {erro}
              </Texto>
            )}
            {previa.erros.length === 0 && <Botao titulo={`Importar ${previa.total} ${previa.total === 1 ? 'aluno' : 'alunos'}`} largo carregando={executando} aoTocar={() => void gravar()} />}
            <Botao titulo="Escolher outra planilha" variante="secundario" largo aoTocar={recomecar} />
          </Cartao>
          <Secao titulo={previa.erros.length > 0 ? 'O que corrigir' : 'Conferência'}>
            <Cartao semPreenchimento>
              {previa.erros.length > 0
                ? previa.erros.slice(0, 100).map((e, i, l) => <Item key={e.linha} titulo={`Linha ${planilha.numeros[e.linha - 1]}: ${planilha.linhas[e.linha - 1].nome ?? 'sem nome'}`} detalhe={e.mensagem} ultimo={i === l.length - 1} />)
                : planilha.linhas
                    .slice(0, MOSTRAR)
                    .map((l, i, t) => (
                      <Item
                        key={planilha.numeros[i]}
                        titulo={l.nome ?? ''}
                        detalhe={[l.nascimento && mostrarData(l.nascimento), l.telefone, l.responsavel_nome && `Responsável: ${l.responsavel_nome}`].filter(Boolean).join('. ')}
                        ultimo={i === t.length - 1}
                      />
                    ))}
            </Cartao>
            {previa.erros.length === 0 && planilha.linhas.length > MOSTRAR && (
              <Texto cor="textoSuave">E mais {planilha.linhas.length - MOSTRAR}.</Texto>
            )}
          </Secao>
        </>
      )}
    </Pagina>
  );
}
