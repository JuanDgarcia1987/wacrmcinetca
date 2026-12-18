// ============================================================
// POST /api/v1/conversations/{id}/purchase — marcar como venta
// Envía evento Purchase a Meta Conversions API con ctwa_clid
// ============================================================

import { NextResponse } from 'next/server';

import { requireRole } from '@/lib/auth/account';
import { sendPurchaseEvent } from '@/lib/meta-conversions';

type PurchaseBody = {
  value?: number;
  currency?: string;
  items?: Array<{
    id: string;
    title?: string;
    quantity?: number;
    itemPrice: number;
  }>;
  orderId?: string;
};

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireRole('agent');
    const { id: conversationId } = await params;

    const body = (await request.json().catch(() => null)) as PurchaseBody | null;
    if (!body) {
      return NextResponse.json({ error: 'Cuerpo inválido' }, { status: 400 });
    }

    // Leer conversación con ctwa_clid para atribución
    const { data: conversation, error: convError } = await ctx.supabase
      .from('conversations')
      .select('id, user_id, contact_id, account_id, ctwa_clid')
      .eq('id', conversationId)
      .eq('account_id', ctx.accountId)
      .maybeSingle();

    if (convError) {
      console.error('[api/purchase] read error:', convError);
      return NextResponse.json({ error: 'Error al leer la conversación' }, { status: 500 });
    }
    if (!conversation) {
      return NextResponse.json({ error: 'Conversación no encontrada' }, { status: 404 });
    }

    // Leer el contacto para obtener el teléfono
    const { data: contact, error: contactError } = await ctx.supabase
      .from('contacts')
      .select('id, phone')
      .eq('id', conversation.contact_id)
      .maybeSingle();

    if (contactError) {
      console.error('[api/purchase] contact read error:', contactError);
      return NextResponse.json({ error: 'Error al leer el contacto' }, { status: 500 });
    }
    if (!contact?.phone) {
      return NextResponse.json({ error: 'El contacto no tiene teléfono' }, { status: 400 });
    }

    // Enviar evento Purchase con ctwa_clid para atribución al anuncio
    const purchaseParams: Record<string, unknown> = {
      phoneNumber: contact.phone,
      value: body.value,
      currency: body.currency ?? 'USD',
      items: body.items,
      orderId: body.orderId,
      clientUserId: conversation.id,
    };

    // Incluir ctwa_clid si existe (atribución Click-to-WhatsApp)
    if (conversation.ctwa_clid) {
      purchaseParams.ctwaClid = conversation.ctwa_clid;
    }

    const result = await sendPurchaseEvent(purchaseParams as any);

    if (!result.success) {
      console.error('[api/purchase] Meta error:', result.error);
      return NextResponse.json(
        { error: 'Error al enviar evento de compra a Meta', detail: result.error },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true, purchaseSent: true, attributed: !!conversation.ctwa_clid });
  } catch (error) {
    console.error('[api/purchase] unexpected error:', error);
    return NextResponse.json(
      { error: 'Error interno' },
      { status: 500 }
    );
  }
}