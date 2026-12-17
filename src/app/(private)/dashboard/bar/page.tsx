import type { Metadata } from 'next';
import { OperationalOrdersPage } from '@/components/dashboard/order/OperationalOrdersPage';

export const metadata: Metadata = { title: 'Mesaro - Bar' };

export default function BarPage() {
  return <OperationalOrdersPage area="bar" />;
}
