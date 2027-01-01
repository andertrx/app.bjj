import { mensagemDoErro } from '@/dados/erros';
import { descrever, type Registro } from '@/dados/historico';
import { cnpjValido, emailValido, formatarCnpj, limparCnpj } from '@/dados/validar';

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
