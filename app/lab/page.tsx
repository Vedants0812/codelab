import type { Metadata } from 'next';
import { Lab } from '@/components/Lab';

export const metadata: Metadata = { title: 'Lab', description: 'Run your Python and predict what each line does.' };
export default function Page() { return <Lab />; }
