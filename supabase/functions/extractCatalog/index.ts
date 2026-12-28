// Supabase Edge Function: extractCatalog
// Lee la foto (o el PDF) de una carta física, un menú impreso o un folleto de
// servicios y extrae los productos de forma estructurada usando Google Gemini (visión).
//
// Se usa Gemini porque tiene una capa gratuita de verdad (sin tarjeta) y visión
// suficiente para leer menús. El contrato de entrada/salida es IDÉNTICO al que
// espera el cliente, así que cambiar de motor (p.ej. volver a Claude) no exige
// tocar el frontend: solo este archivo.
//
// Despliegue (una sola vez):
//   1. supabase login   (cuenta dueña del proyecto)
//   2. supabase secrets set GEMINI_API_KEY=AIza...  --project-ref <REF>
//   3. supabase functions deploy extractCatalog --no-verify-jwt --project-ref <REF>
//
// El cliente lo invoca con:
//   supabase.functions.invoke('extractCatalog', { body: { images: [{ data, mediaType }] } })
// donde `data` es la imagen en base64 (sin el prefijo data:) y `mediaType`
// algo como "image/jpeg". Se aceptan varias imágenes (una carta puede tener
// varias páginas).

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// gemini-3.6-flash: rápido, con visión y elegible en la capa gratuita
// (el modelo que Google recomienda para cuentas nuevas). Sobreescribible con GEMINI_MODEL.
const DEFAULT_MODEL = "gemini-3.6-flash";

const ALLOWED_MEDIA = new Set([
  "image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf",
]);

interface VisionImage {
  data: string;       // base64 sin prefijo
  mediaType: string;  // p.ej. image/jpeg
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const images: VisionImage[] = Array.isArray(body?.images) ? body.images : [];

    const valid = images
      .filter((img) => img && typeof img.data === "string" && img.data.length > 0)
      .map((img) => ({
        data: img.data,
        mediaType: ALLOWED_MEDIA.has(img.mediaType) ? img.mediaType : "image/jpeg",
      }))
      .slice(0, 5); // tope de seguridad: hasta 5 páginas por análisis

    if (valid.length === 0) {
      throw new Error("No se recibió ninguna imagen para analizar.");
    }

    const hasPdf = valid.some((file) => file.mediaType === "application/pdf");

    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) throw new Error("Falta el secreto GEMINI_API_KEY en el proyecto.");
    const model = Deno.env.get("GEMINI_MODEL") || DEFAULT_MODEL;

    const instruction =
      "Eres un asistente que digitaliza catálogos. Analiza la(s) imagen(es) de una " +
      "carta física, un menú impreso, una lista de precios o un folleto de servicios y " +
      "extrae CADA producto o servicio que aparezca.\n\n" +
      "Para cada uno devuelve:\n" +
      '- "name": el nombre del producto o servicio (obligatorio, tal cual aparece).\n' +
      '- "category": la sección/categoría bajo la que está listado (ej. "Entradas", ' +
      '"Bebidas", "Cortes de cabello"). Si no hay secciones, deja "".\n' +
      '- "price": el precio tal como aparece, incluyendo el símbolo si lo tiene ' +
      '(ej. "$12.50", "8,00"). Si no tiene precio visible, deja "".\n' +
      '- "description": la descripción o ingredientes si aparecen; si no, deja "".\n' +
      '- "imageIndex": el número (empezando en 0) de la imagen donde aparece este ' +
      "producto. Si solo se envió una imagen, usa 0.\n" +
      '- "box": si junto al producto hay una FOTO real de ese producto, su recuadro ' +
      "en la forma [ymin, xmin, ymax, xmax] con enteros de 0 a 1000 (proporción " +
      "respecto al alto y ancho de la imagen, en ese orden exacto). Si el producto " +
      "NO tiene una foto propia (p.ej. es un menú solo de texto), usa null.\n\n" +
      "Reglas:\n" +
      "- Extrae SOLO lo que realmente se ve; no inventes productos, precios ni descripciones.\n" +
      "- El \"box\" debe rodear ÚNICAMENTE la fotografía del producto, no su texto ni su precio.\n" +
      "- Respeta el idioma original del texto de la imagen.\n" +
      "- Si un producto tiene varios tamaños/precios, crea una entrada por variante e " +
      'indícalo en el nombre (ej. "Pizza Margarita (Grande)").\n' +
      "- Ignora encabezados, teléfonos, direcciones, horarios y textos que no sean productos.\n" +
      (hasPdf
        ? '- El archivo es un PDF: recorre TODAS sus páginas, usa "imageIndex": 0 y "box": null.\n'
        : "") +
      "\n" +
      'Responde ÚNICAMENTE con JSON válido con esta forma exacta: ' +
      '{"products":[{"name":"","category":"","price":"","description":"","imageIndex":0,"box":null}]}';

    const parts: any[] = valid.map((img) => ({
      inline_data: { mime_type: img.mediaType, data: img.data },
    }));
    parts.push({ text: instruction });

    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            temperature: 0,
            maxOutputTokens: hasPdf ? 32768 : 8192,
            responseMimeType: "application/json",
          },
        }),
      },
    );

    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data?.error?.message || `Gemini API respondió ${resp.status}`);
    }

    const text: string =
      data?.candidates?.[0]?.content?.parts
        ?.map((p: any) => p?.text ?? "")
        .join("") ?? "";

    let products: any[] = [];
    try {
      const match = text.match(/\{[\s\S]*\}/) || text.match(/\[[\s\S]*\]/);
      const parsed = JSON.parse(match ? match[0] : text);
      products = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.products) ? parsed.products : []);
    } catch {
      products = [];
    }

    if (products.length === 0 && data?.candidates?.[0]?.finishReason === "MAX_TOKENS") {
      throw new Error("La carta es demasiado larga para leerla de una vez. Súbela por partes.");
    }

    // Valida el recuadro: 4 números finitos, acotados a 0..1000 y con área real.
    const sanitizeBox = (raw: unknown): number[] | null => {
      if (!Array.isArray(raw) || raw.length !== 4) return null;
      const nums = raw.map((n) => Number(n));
      if (nums.some((n) => !isFinite(n))) return null;
      const clamp = (n: number) => Math.max(0, Math.min(1000, Math.round(n)));
      const [ymin, xmin, ymax, xmax] = nums.map(clamp);
      if (ymax - ymin < 2 || xmax - xmin < 2) return null; // recuadro vacío/inválido
      return [ymin, xmin, ymax, xmax];
    };

    // Saneamiento básico: solo strings, y descarta entradas sin nombre.
    const clean = products
      .map((p) => {
        const idx = Number(p?.imageIndex);
        return {
          name: String(p?.name ?? "").trim(),
          category: String(p?.category ?? "").trim(),
          price: String(p?.price ?? "").trim(),
          description: String(p?.description ?? "").trim(),
          imageIndex: Number.isInteger(idx) && idx >= 0 && idx < valid.length ? idx : 0,
          box: sanitizeBox(p?.box),
        };
      })
      .filter((p) => p.name.length > 0)
      .slice(0, 300);

    return new Response(JSON.stringify({ products: clean }), {
      headers: { ...corsHeaders, "content-type": "application/json" },
    });
  } catch (e) {
    // 200 con products vacío para que el cliente no rompa; el mensaje va aparte.
    return new Response(
      JSON.stringify({ error: (e as Error).message, products: [] }),
      { status: 200, headers: { ...corsHeaders, "content-type": "application/json" } },
    );
  }
});
