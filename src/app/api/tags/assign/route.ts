// ============================================================
// POST /api/tags/assign — asignar etiqueta a un contacto
// Usa service role para saltarse RLS
// ============================================================

import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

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

    const { data: tag } = await supabase
      .from("tags")
      .select("id")
      .eq("name", tag_name)
      .maybeSingle();

    if (!tag) {
      return NextResponse.json({ error: "Tag no encontrado: " + tag_name }, { status: 404 });
    }

    const { error } = await supabase.from("contact_tags").insert({
      contact_id: contact_id,
      tag_id: tag.id,
    });

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ ok: true, message: "Tag ya asignado" });
      }
      console.error("[api/tags/assign] error:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, message: "Tag asignado" });
  } catch (err) {
    console.error("[api/tags/assign] unexpected error:", err);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
