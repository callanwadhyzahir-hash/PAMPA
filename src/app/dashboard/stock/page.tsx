import { redirect } from 'next/navigation';

/** Stock is now managed from each product's form. */
export default function StockPage() {
  redirect('/dashboard/products');
}
