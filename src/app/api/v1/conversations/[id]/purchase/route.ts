// ============================================================
// POST /api/v1/conversations/{id}/purchase — marcar como venta
// Envía evento Purchase a Meta Conversions API y rastrea en DB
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

    // Leer conversación con contacto (para obtener el teléfono y user_id)
    const { data: conversation, error: convError } = await ctx.supabase
      .from('conversations')
      .select(`
        id,
        user_id,
        purchase_sent_at,
        contact:contact_id (
          id,
          phone
        )
      `)
      .eq('id', conversationId)
      .eq('account_id', ctx.accountId)
      .maybeSingle();

    if (convError) {
      console.error('[api/purchase] read error:', convError);
      return NextResponse.json({ error: 'Error al leer conversación' }, { status: 500 });
    }
    if (!conversation) {
      return NextResponse.json({ error: 'Conversación no encontrada' }, { status: 404 });
    }

    // Evitar duplicados: si ya se envió el evento de compra, no reenviar
    if (conversation.purchase_sent_at) {
      return NextResponse.json({ error: 'Ya se registró una compra para esta conversación' }, { status: 409 });
    }

    const contact = (conversation as any).contact as { phone?: string; id?: string } | null;
    if (!contact?.phone) {
      return NextResponse.json({ error: 'El contacto no tiene teléfono' }, { status: 400 });
    }

    // Enviar evento Purchase a Meta Conversions API
    const result = await sendPurchaseEvent({
      phoneNumber: contact.phone,
      value: body.value,
      currency: body.currency ?? 'USD',
      items: body.items,
      orderId: body.orderId,
      clientUserId: conversation.id,
    });

    if (!result.success) {
      console.error('[api/purchase] Meta error:', result.error);
      return NextResponse.json(
        { error: 'Error al enviar evento de compra a Meta', detail: result.error },
        { status: 502 }
      );
    }

    // Marcar como enviada en la base de datos
    const { error: updateError } = await ctx.supabase
      .from('conversations')
      .update({ purchase_sent_at: new Date().toISOString() })
      .eq('id', conversationId)
      .eq('account_id', ctx.accountId);

    if (updateError) {
      console.error('[api/purchase] update error:', updateError);
      return NextResponse.json({
        ok: true,
        warning: 'Evento enviado a Meta pero no se pudo rastrear en CRM',
      });
    }

    // ============================================================
    // Asignar tag "Compra completada" al contacto
    // ============================================================
    const userId = (conversation as any).user_id;
    const contactId = contact.id;

    if (userId && contactId) {
      try {
        // Buscar tag existente
        const { data: existingTags } = await ctx.supabase
          .from('tags')
          .select('id')
          .eq('user_id', userId)
          .eq('name', 'Compra completada')
          .maybeSingle();

        let tagId = existingTags?.id;

        // Si no existe, crearlo
        if (!tagId) {
          const { data: newTag, error: tagError } = await ctx.supabase
            .from('tags')
            .insert({
              user_id: userId,
              name: 'Compra completada',
              color: '#10b981', // verde
            })
            .select('id')
            .single();

          if (tagError) {
            console.warn('[api/purchase] no se pudo crear tag:', tagError.message);
          } else {
            tagId = newTag.id;
          }
        }

        // Asignar tag al contacto
        if (tagId) {
          await ctx.supabase
            .from('contact_tags')
            .insert({
              contact_id: contactId,
              tag_id: tagId,
            });
        }
      } catch (tagErr) {
        // No bloquear la respuesta por un error de tag
        console.warn('[api/purchase] error asignando tag:', tagErr);
      }
    }

    return NextResponse.json({ ok: true, purchaseSent: true });
  } catch (error) {
    console.error('[api/purchase] unexpected error:', error);
    return NextResponse.json(
      { error: 'Error interno' },
      { status: 500 }
    );
  }
}
