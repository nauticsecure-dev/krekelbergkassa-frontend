import type { NextRequest } from 'next/server';
import { proxyPrivateFile } from '@/lib/private-file-proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return proxyPrivateFile(request, (await context.params).id, false);
}
export const HEAD = GET;
