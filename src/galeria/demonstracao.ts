/**
 * DADOS DE DEMONSTRAÇÃO, usados só na galeria de componentes.
 * As faixas reais virão do cadastro de cada academia. Conferir com a federação.
 */
import type { DesenhoFaixa } from '@/ui/Faixa';

const PRETO = '#17181a';
const BRANCO = '#f3f1ea';
const VERMELHO = '#b3201f';

const comum = { corPonteira: PRETO, corGrau: BRANCO, grausMaximo: 4 };

export const adulto: DesenhoFaixa[] = [
  { nome: 'branca', cor: BRANCO, ...comum },
  { nome: 'azul', cor: '#1f4fa3', ...comum },
  { nome: 'roxa', cor: '#5b2d86', ...comum },
  { nome: 'marrom', cor: '#5f3a22', ...comum },
  { nome: 'preta', cor: PRETO, corPonteira: VERMELHO, corBordaPonteira: BRANCO, corGrau: BRANCO, grausMaximo: 6 },
  { nome: 'vermelha e preta', cor: VERMELHO, corAlternada: PRETO, corPonteira: VERMELHO, corBordaPonteira: BRANCO, corGrau: BRANCO, grausMaximo: 7 },
];

const mescladas = (nome: string, cor: string): DesenhoFaixa[] => [
  { nome: `${nome} e branca`, cor, corCentral: BRANCO, ...comum },
  { nome, cor, ...comum },
  { nome: `${nome} e preta`, cor, corCentral: PRETO, ...comum },
];

export const infantil: DesenhoFaixa[] = [
  { nome: 'branca', cor: BRANCO, ...comum },
  ...mescladas('cinza', '#83898f'),
  ...mescladas('amarela', '#e5b421'),
  ...mescladas('laranja', '#d9691e'),
  ...mescladas('verde', '#2b7a45'),
];

export type AlunoDemo = { id: string; nome: string; faixa: DesenhoFaixa; graus: number; frequencia: string; alerta?: string };
const [branca, azul, roxa, marrom] = adulto;

export const alunos: AlunoDemo[] = [
  { id: '1', nome: 'Rafael Monteiro', faixa: azul, graus: 2, frequencia: '11 aulas em 30 dias' },
  { id: '2', nome: 'Juliana Prado', faixa: roxa, graus: 1, frequencia: '14 aulas em 30 dias', alerta: 'Evitar impacto no joelho esquerdo' },
  { id: '3', nome: 'Caio Nakamura', faixa: branca, graus: 3, frequencia: '8 aulas em 30 dias' },
  { id: '4', nome: 'Maria Eduarda de Albuquerque Vasconcelos', faixa: branca, graus: 0, frequencia: 'Primeira semana' },
  { id: '5', nome: 'Tiago Brandão', faixa: marrom, graus: 4, frequencia: '16 aulas em 30 dias' },
  { id: '6', nome: 'Lívia Sampaio', faixa: azul, graus: 0, frequencia: '5 aulas em 30 dias' },
];
