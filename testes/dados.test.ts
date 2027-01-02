import { mensagemDoErro } from '@/dados/erros';
import { juntarBlocos, resumoHorarios, separarBlocos } from '@/dados/horarios';
import { descrever, type Registro } from '@/dados/historico';
import { cnpjValido, cpfValido, emailValido, formatarCnpj, horaValida, idade, inicioDaSemana, lerData, limparCnpj, mascaraCpf, mascaraData, mascaraTelefone, somarDias } from '@/dados/validar';

describe('CNPJ', () => {
  it('aceita números e o formato novo com letras', () => {
    expect(cnpjValido('11.222.333/0001-81')).toBe(true);
    expect(cnpjValido('12.ABC.345/01DE-35')).toBe(true);
    expect(cnpjValido('12.abc.345/01de-35')).toBe(true);
  });
  it('recusa dígito errado, repetidos e incompletos', () => {
    for (const c of ['11.222.333/0001-82', '00000000000000', '11.222.333', '']) expect(cnpjValido(c)).toBe(false);
  });
  it('formata o que limpa', () => expect(formatarCnpj(limparCnpj('11.222.333/0001-81'))).toBe('11.222.333/0001-81'));
});

it('confere e-mail', () => {
  expect(emailValido(' ana@x.com ')).toBe(true);
  expect(emailValido('ana@x')).toBe(false);
});

describe('mensagens de erro', () => {
  it('nunca mostra texto técnico', () => {
    expect(mensagemDoErro(new Error('duplicate key violates constraint'))).toMatch(/^Não deu certo/);
    expect(mensagemDoErro({ code: '42501', message: 'permission denied for table contas' })).toBe('Você não tem permissão para fazer isso.');
    expect(mensagemDoErro(null)).toMatch(/^Não deu certo/);
    expect(mensagemDoErro({ name: 'AuthRetryableFetchError', status: 500, message: '{}' })).toMatch(/^Não deu certo/);
    expect(mensagemDoErro({ name: 'AuthRetryableFetchError', status: 0, message: 'Failed to fetch' })).toMatch(/^Sem internet/);
  });
  it('mostra a mensagem do servidor quando ela é para a pessoa', () =>
    expect(mensagemDoErro({ code: 'P0001', message: 'A academia precisa ter ao menos um dono.' })).toBe('A academia precisa ter ao menos um dono.'));
  it('reconhece falta de internet', () => expect(mensagemDoErro(new TypeError('Failed to fetch'))).toMatch(/Sem internet/));
});

describe('histórico em frases', () => {
  const r = (x: Partial<Registro>): Registro => ({ id: 1, quem: 'Ana', tabela: 'academias', acao: 'update', alvo: null, antes: null, depois: null, criado_em: '', ...x });
  it('descreve o antes e o depois', () =>
    expect(descrever(r({ antes: { cidade: 'Recife' }, depois: { cidade: 'Olinda' } }), {})).toBe('Alterou cidade de "Recife" para "Olinda"'));
  it('descreve funções e permissões', () => {
    expect(descrever(r({ tabela: 'vinculo_papeis', acao: 'insert', alvo: 'Léo', depois: { papel: 'recepcao' } }), {})).toBe('Deu a função Recepção a Léo');
    expect(descrever(r({ tabela: 'papel_permissoes', alvo: 'gestor', antes: { permissao: 'x' }, depois: { permissao: 'x', permitido: false } }), { x: 'Editar' })).toBe('Bloqueou "Editar" para Gestor');
  });
});

describe('CPF, telefone e datas', () => {
  it('confere o CPF', () => {
    expect(cpfValido('529.982.247-25')).toBe(true);
    for (const c of ['529.982.247-26', '111.111.111-11', '123']) expect(cpfValido(c)).toBe(false);
  });
  it('formata enquanto digita', () => {
    expect(mascaraCpf('5299')).toBe('529.9');
    expect(mascaraCpf('52998224725')).toBe('529.982.247-25');
    expect(mascaraTelefone('81988887777')).toBe('(81) 98888-7777');
    expect(mascaraTelefone('8133334444')).toBe('(81) 3333-4444');
    expect(mascaraTelefone('+55 81 98888-7777')).toBe('(81) 98888-7777');
    expect(mascaraData('3112')).toBe('31/12');
    expect(mascaraData('31122020')).toBe('31/12/2020');
  });
  it('recusa data que não existe', () => {
    expect(lerData('29/02/2024')).toBe('2024-02-29');
    for (const d of ['29/02/2023', '31/04/2020', '1/1/2020', '']) expect(lerData(d)).toBeNull();
  });
  it('calcula a idade no dia do aniversário', () => {
    expect(idade('2009-01-02', '2027-01-01')).toBe(17);
    expect(idade('2009-01-01', '2027-01-01')).toBe(18);
  });
});

it('histórico de aluno cita o campo, nunca o valor', () => {
  const r: Registro = { id: 1, quem: 'Ana', tabela: 'pessoa_privado', acao: 'update', alvo: 'Léo', antes: null, depois: { campos: ['cpf', 'telefone'] }, criado_em: '' };
  expect(descrever(r, {})).toBe('Alterou de Léo: CPF, telefone');
});

describe('agenda', () => {
  it('a semana começa na segunda, inclusive na virada do ano', () => {
    expect(inicioDaSemana('2027-01-01')).toBe('2026-12-28');
    expect(inicioDaSemana('2027-01-03')).toBe('2026-12-28');
    expect(inicioDaSemana('2027-01-04')).toBe('2027-01-04');
    expect(somarDias('2028-02-28', 1)).toBe('2028-02-29');
  });
  it('confere a hora', () => {
    expect(horaValida('19:30')).toBe(true);
    for (const h of ['24:00', '9:00', '12:60', '']) expect(horaValida(h)).toBe(false);
  });
  it('agrupa e separa horários da turma', () => {
    const h = [
      { dia: 3, hora: '19:00', duracao: 60 },
      { dia: 1, hora: '19:00', duracao: 60 },
      { dia: 6, hora: '10:00', duracao: 90 },
    ];
    expect(resumoHorarios(h)).toBe('Seg, Qua 19:00; Sáb 10:00');
    expect(separarBlocos(juntarBlocos(h))).toEqual(expect.arrayContaining(h));
    expect(juntarBlocos(h)).toHaveLength(2);
  });
});
