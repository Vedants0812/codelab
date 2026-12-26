import Image from 'next/image';

/** The picture is a still from the example's own 3D run, made by scripts/stills. */
export const ExampleCard = ({ slug, title, trap, small }: { slug: string; title: string; trap: string; small?: boolean }) => (
  <span className="card">
    <Image src={`/examples/${slug}.webp`} alt="" width={960} height={600} sizes={small ? '140px' : '(max-width: 640px) 100vw, (max-width: 1000px) 50vw, 420px'} />
    <span className="card-text"><b>{title}</b><span>{trap}</span></span>
  </span>
);
