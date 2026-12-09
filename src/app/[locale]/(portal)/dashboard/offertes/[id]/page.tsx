'use client';
import { useParams } from 'next/navigation';
import { QuotationPanel } from '@/components/admin/QuotationPanel';
export default function CustomerQuotation() { const { id } = useParams<{ id: string }>(); return <div className="mx-auto max-w-4xl py-8"><QuotationPanel id={id} portal /></div>; }
