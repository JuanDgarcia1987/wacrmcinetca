// ============================================================
// POST /api/tags/assign — asignar etiqueta a un contacto
// Reemplaza cualquier etiqueta de segmentación anterior
// ============================================================

import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const TAG_NAMES = ["Pagado", "En Proceso", "Enviado", "Entregado", "No Interesado"];

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { contact_id, tag_name } = body;

    if (!contact_id || !tag_name) {
      return NextResponse.json({ error: "contact_id y tag_name requeridos" }, { status: 400 });
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    // Buscar el tag nuevo por nombre
    const { data: newTag } = await supabase
      .from("tags")
      .select("id")
      .eq("name", tag_name)
      .maybeSingle();

    if (!newTag) {
      return NextResponse.json({ error: "Tag no encontrado: " + tag_name }, { status: 404 });
    }

    // Buscar los IDs de todas las etiquetas de segmentación
    const { data: allTags } = await supabase
      .from("tags")
      .select("id, name")
      .in("name", TAG_NAMES);

    const tagIds = (allTags || []).map((t: { id: string }) => t.id);

    // Quitar todas las etiquetas de segmentación anteriores del contacto
    if (tagIds.length > 0) {
      await supabase
        .from("contact_tags")
        .delete()
        .eq("contact_id", contact_id)
        .in("tag_id", tagIds);
    }

    // Asignar la nueva etiqueta
    const { error } = await supabase.from("contact_tags").insert({
      contact_id: contact_id,
      tag_id: newTag.id,
    });

    if (error) {
      console.error("[api/tags/assign] error:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, message: 'Etiqueta "' + tag_name + '" asignada' });
  } catch (err) {
    console.error("[api/tags/assign] unexpected error:", err);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
