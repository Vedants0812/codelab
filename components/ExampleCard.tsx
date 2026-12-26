import Image from 'next/image';

/** The picture is a still from the example's own 3D run, made by scripts/stills. */
export const ExampleCard = ({ slug, title, trap }: { slug: string; title: string; trap: string }) => (
  <span className="card">
    <Image src={`/examples/${slug}.webp`} alt="" width={960} height={600} sizes="(max-width: 700px) 100vw, 420px" />
    <span className="card-text"><b>{title}</b><span>{trap}</span></span>
  </span>
);
