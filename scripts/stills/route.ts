import { writeFile } from 'node:fs/promises';
import { EXAMPLES } from '@/engine/examples';

export async function POST(req: Request) {
  const { slug, image } = await req.json();
  const share = slug === 'share';
  if (process.env.NODE_ENV !== 'development' || (!share && !EXAMPLES.some(e => e.slug === slug))) return new Response(null, { status: 404 });
  await writeFile(share ? 'app/opengraph-image.jpg' : `public/examples/${slug}.webp`, Buffer.from(image.split(',')[1], 'base64'));
  return new Response('ok');
}
