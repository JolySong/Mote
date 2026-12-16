import {
  type OnlineStickerItem,
  type PagesFunctionContext,
  searchChineseBqb,
  searchGiphy,
  searchKlipy,
} from './_shared';

export async function onRequestGet(context: PagesFunctionContext): Promise<Response> {
  const url = new URL(context.request.url);
  const rawQuery = (url.searchParams.get('q') || '').slice(0, 80);
  const rawSource = url.searchParams.get('source') || 'chinesebqb';
  const rawLimit = Number(url.searchParams.get('limit'));
  const rawOffset = Number(url.searchParams.get('offset'));
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.floor(rawLimit), 1), 48) : 24;
  const offset = Number.isFinite(rawOffset) ? Math.max(Math.floor(rawOffset), 0) : 0;

  const klipyKey = context.env?.KLIPY_API_KEY?.trim() || '';
  const giphyKey = context.env?.GIPHY_API_KEY?.trim() || '';

  const availableSources: Array<'chinesebqb' | 'klipy' | 'giphy'> = ['chinesebqb'];
  if (klipyKey) availableSources.push('klipy');
  if (giphyKey) availableSources.push('giphy');

  try {
    let items: OnlineStickerItem[] = [];
    if (rawSource === 'klipy' && klipyKey) {
      items = await searchKlipy(klipyKey, rawQuery, limit);
    } else if (rawSource === 'giphy' && giphyKey) {
      items = await searchGiphy(giphyKey, rawQuery, limit);
    } else {
      items = await searchChineseBqb(rawQuery, limit, offset);
    }

    return new Response(
      JSON.stringify({
        items,
        source: availableSources.includes(rawSource as 'chinesebqb' | 'klipy' | 'giphy')
          ? rawSource
          : 'chinesebqb',
        availableSources,
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=120',
        },
      },
    );
  } catch {
    return new Response(
      JSON.stringify({
        error: 'Failed to search online stickers',
        items: [],
        availableSources,
      }),
      {
        status: 502,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
        },
      },
    );
  }
}
