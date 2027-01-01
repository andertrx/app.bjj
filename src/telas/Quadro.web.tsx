import { linkDoTocador, type Endereco } from '@/dados/videos';

/** O vídeo no navegador. */
export function Quadro({ video, titulo }: { video: Endereco; titulo: string }) {
  return <iframe title={`Vídeo: ${titulo}`} src={linkDoTocador(video)} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" style={{ width: '100%', height: '100%', border: 0, display: 'block', background: '#000000' }} />;
}
