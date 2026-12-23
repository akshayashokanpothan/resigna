import type { Metadata } from 'next';
import { DocHeader } from '../DocHeader';
import { ProductSpecimens } from './ProductSpecimens';

export const metadata: Metadata = { title: 'Product components' };

export default function ProductPage() {
  return (
    <>
      <DocHeader eyebrow="Product components" title="Resigna’s own building blocks">
        <p>
          The pieces built from the base components that make Resigna feel like Resigna: shell and
          navigation, AI suggestions, evidence, knowledge, onboarding, sharing, billing and
          integrations. Grouped as they appear in the app, each with the states you will meet.
        </p>
      </DocHeader>
      <ProductSpecimens />
    </>
  );
}
