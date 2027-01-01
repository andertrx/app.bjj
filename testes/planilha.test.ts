import { strToU8, zipSync } from 'fflate';

import { cabeNaIdade } from '@/dados/matricula';
import { lerCsv, lerPlanilha, MODELO, montarLinhas } from '@/dados/planilha';

const csv = (t: string) => montarLinhas(lerCsv(t));

describe('planilha de alunos', () => {
  it('reconhece colunas com outros nomes, acentos e separadores', () => {
    const p = csv('ALUNO;Data de Nascimento;Responsável;Celular do responsável;Faixa\nCaio Lima;2/3/2017;"Lima; Márcia";81988887777;Branca\n\nLia;05/06/19;;;\n');
    expect(p.linhas).toEqual([
      { nome: 'Caio Lima', nascimento: '2017-03-02', responsavel_nome: 'Lima; Márcia', responsavel_telefone: '81988887777' },
      { nome: 'Lia', nascimento: '2019-06-05' },
    ]);
    expect(p.numeros).toEqual([2, 4]);
    expect(p.ignoradas).toEqual(['Faixa']);
  });
  it('aceita o que vem ao colar de uma planilha', () => expect(csv('Nome completo\tNascimento\nAna "Bia" Sá\t1990-01-02').linhas).toEqual([{ nome: 'Ana "Bia" Sá', nascimento: '1990-01-02' }]));
  it('não troca dia por mês nem adivinha data', () => {
    expect(csv('nome,nascimento\nA,03/04/2015').linhas[0].nascimento).toBe('2015-04-03');
    expect(csv('nome,nascimento\nA,março de 2015').linhas[0].nascimento).toBe('data inválida');
    expect(csv('nome,nascimento\nA,10/10/85').linhas[0].nascimento).toBe('1985-10-10');
  });
  it('pede as colunas obrigatórias', () => expect(() => csv('nome;telefone\nA;1')).toThrow(expect.objectContaining({ code: 'P0001' })));
  it('o modelo que a gente entrega funciona', () => {
    const p = csv(MODELO);
    expect(p.ignoradas).toEqual([]);
    expect(p.linhas).toHaveLength(2);
    expect(p.linhas[0]).toMatchObject({ nascimento: '2016-03-15', parentesco: 'Mãe', endereco: 'Rua das Flores, 10' });
  });
  it('lê CSV antigo do Windows', () => expect(lerPlanilha(Uint8Array.from([...'nome;nascimento\nJos'].map((c) => c.charCodeAt(0)).concat([0xe9], [...';01/01/2000'].map((c) => c.charCodeAt(0))))).linhas[0].nome).toBe('José'));
  it('lê o Excel: textos comuns, datas em número, CPF sem zero e células puladas', () => {
    const aba = `<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="D1" t="inlineStr"><is><t>CPF</t></is></c><c r="E1" t="str"><v>Telefone</v></c></row>
      <row r="3"><c r="A3" t="s"><v>2</v></c><c r="B3" s="1"><v>42796</v></c><c r="C3"/><c r="D3"><v>1234567890</v></c><c r="E3"><v>8.1988887777E10</v></c></row></sheetData></worksheet>`;
    const comuns = '<sst><si><t>Nome</t></si><si><r><t>Nasci</t></r><r><t xml:space="preserve">mento</t></r></si><si><t>Zé &amp; Cia</t></si></sst>';
    const p = lerPlanilha(zipSync({ 'xl/worksheets/sheet1.xml': strToU8(aba), 'xl/sharedStrings.xml': strToU8(comuns) }));
    expect(p.linhas).toEqual([{ nome: 'Zé & Cia', nascimento: '2017-03-02', cpf: '01234567890', telefone: '81988887777' }]);
    expect(p.numeros).toEqual([3]);
  });
  it('explica quando o arquivo está estragado', () => expect(() => lerPlanilha(Uint8Array.from([0x50, 0x4b, 1, 2]))).toThrow(expect.objectContaining({ code: 'P0001' })));
});

it('confere a idade da turma', () => {
  expect(cabeNaIdade({ idade_min: 4, idade_max: 12 }, 12)).toBe(true);
  expect(cabeNaIdade({ idade_min: 4, idade_max: 12 }, 13)).toBe(false);
  expect(cabeNaIdade({ idade_min: null, idade_max: null }, 70)).toBe(true);
});
