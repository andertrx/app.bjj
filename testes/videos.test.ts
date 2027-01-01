import { descrever } from '@/dados/historico';
import { assuntos, lerLink, linkDoTocador, linkDoVideo, maisNovos, paraQuem, type Video } from '@/dados/videos';

jest.mock('@/dados/supabase', () => ({ chamar: jest.fn() }));
const yt = (codigo = 'dQw4w9WgXcQ', em_pe = false) => ({ origem: 'youtube', codigo, chave: null, em_pe });
const vi = (chave: string | null = null) => ({ origem: 'vimeo', codigo: '123456789', chave, em_pe: false });

test.each([
  ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', yt()],
  ['https://youtu.be/dQw4w9WgXcQ?si=abc&t=10', yt()],
  [' youtube.com/watch?app=desktop&v=dQw4w9WgXcQ&list=PL1 ', yt()],
  ['https://m.youtube.com/live/dQw4w9WgXcQ?feature=share', yt()],
  ['https://www.youtube.com/embed/dQw4w9WgXcQ', yt()],
  ['https://youtube.com/shorts/dQw4w9WgXcQ?si=x', yt('dQw4w9WgXcQ', true)],
  ['https://vimeo.com/123456789', vi()],
  ['https://vimeo.com/123456789/ABCDEF1234?share=copy', vi('abcdef1234')],
  ['https://player.vimeo.com/video/123456789?h=abcdef1234&x=1', vi('abcdef1234')],
  ['https://vimeo.com/channels/staffpicks/123456789', vi()],
])('entende %s', (link, esperado) => expect(lerLink(link)).toEqual(esperado));

test.each(['', 'oi', 'https://www.youtube.com/@canal', 'https://www.youtube.com/playlist?list=PL123', 'https://youtu.be/curto', 'https://youtu.be/dQw4w9WgXcQdemais', 'https://youtube.com.golpe.com/watch?v=dQw4w9WgXcQ', 'https://golpe.com/?u=youtu.be/dQw4w9WgXcQ', 'https://vimeo.com/sobre', 'javascript:alert(1)'])('recusa %s', (link) => expect(lerLink(link)).toBeNull());

test('o link montado volta a ser o mesmo vídeo', () => {
  for (const e of [yt(), yt('dQw4w9WgXcQ', true), vi(), vi('abcdef1234')] as never[]) expect(lerLink(linkDoVideo(e))).toEqual(e);
  expect(linkDoTocador(vi('abcdef1234') as never)).toBe('https://player.vimeo.com/video/123456789?autoplay=1&dnt=1&h=abcdef1234');
});
const video = (x: object) => ({ ...yt(), id: '1', titulo: 'A', descricao: null, assunto: 'Guarda', para_todos: false, publicado_em: null, para: [], faixas: [], ...x }) as Video;
test('listas', () => {
  expect(assuntos([{ assunto: 'Queda' }, { assunto: 'Ância' }, { assunto: 'Queda' }])).toEqual(['Ância', 'Queda']);
  expect(maisNovos([video({ id: 'a', publicado_em: '2027-01-01' }), video({ id: 'r' }), video({ id: 'b', publicado_em: '2027-01-02' })], 2).map((v) => v.id)).toEqual(['b', 'a']);
  expect([paraQuem(video({ para_todos: true })), paraQuem(video({})), paraQuem(video({ faixas: [{ nome: 'Branca' }, { nome: 'Branca' }, { nome: 'Azul' }] }))]).toEqual(['Todas as faixas', 'Nenhuma faixa', 'Branca, Azul']);
});
test('histórico', () => {
  const h = (acao: 'insert' | 'delete', depois: object) => descrever({ id: 1, quem: 'Ana', tabela: 'videos', acao, alvo: 'Raspagem', antes: null, depois: depois as never, criado_em: '' }, {});
  expect(h('insert', { publicado: true, para: 'Azul, Roxa' })).toBe('Cadastrou o vídeo Raspagem. Publicado para Azul, Roxa');
  expect(h('delete', {})).toBe('Apagou o vídeo Raspagem');
});
