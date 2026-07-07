import type { Metadata } from 'next';
import { listCategories } from '@/features/categories/queries';
import { CategoryManager } from '@/features/categories/components/category-manager';

export const metadata: Metadata = { title: 'Categorias' };

export default async function CategoriesSettingsPage() {
  const categories = await listCategories({ includeArchived: true });
  return <CategoryManager categories={categories} />;
}
