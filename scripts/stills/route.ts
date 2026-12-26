import { writeFile } from 'node:fs/promises';
import { EXAMPLES } from '@/engine/examples';

export async function POST(req: Request) {
  const { slug, image } = await req.json();
  if (process.env.NODE_ENV !== 'development' || !EXAMPLES.some(e => e.slug === slug)) return new Response(null, { status: 404 });
  await writeFile(`public/examples/${slug}.webp`, Buffer.from(image.split(',')[1], 'base64'));
  return new Response('ok');
}
