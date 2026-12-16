import {
  type PagesFunctionContext,
  fetchAllowlistedImage,
  validateAllowedImageUrl,
} from './_shared';

export async function onRequestGet(context: PagesFunctionContext): Promise<Response> {
  const url = new URL(context.request.url);
  const rawUrl = (url.searchParams.get('url') || '').trim();
  const validatedUrl = validateAllowedImageUrl(rawUrl);

  if (!validatedUrl) {
    return new Response(JSON.stringify({ error: 'Invalid or disallowed image URL' }), {
      status: 400,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
      },
    });
  }

  try {
    const { body, mimeType } = await fetchAllowlistedImage(validatedUrl);
    return new Response(body.buffer as ArrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': mimeType,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=86400',
      },
    });
  } catch {
    return new Response(JSON.stringify({ error: 'Unable to fetch sticker image' }), {
      status: 502,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
      },
    });
  }
}
