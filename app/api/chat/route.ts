import { NextResponse } from 'next/server';
import sources from '../../../config/sources.json';
import { getOpenAIClient } from '../../../lib/openai';
import { getRpohvDetail, searchRpohv, detailToFragment } from '../../../lib/rpohvClient';
import { normalizeQuery, RetrievalFragment } from '../../../lib/normalize';
import { fetchSummary, resolveCID, summaryToFragment } from '../../../lib/pubchemClient';

interface ChatRequestBody {
  message: string;
  mode?: 'ru' | 'intl';
  history?: { role: 'user' | 'assistant'; content: string }[];
}

interface CitationItem {
  id: string;
  title: string;
  url: string;
  quoteOrSnippet?: string;
}

function fragmentsToCitations(fragments: RetrievalFragment[]): CitationItem[] {
  return fragments.map((frag, idx) => ({
    id: `${idx + 1}`,
    title: frag.sourceName,
    url: frag.url,
    quoteOrSnippet: frag.extractedText,
  }));
}

function regulationFragments(): RetrievalFragment[] {
  if (!Array.isArray(sources.baseRegulations)) return [];
  return sources.baseRegulations.map((doc: any) => ({
    sourceName: doc.code || doc.title,
    url: doc.url,
    extractedText: `${doc.code ? doc.code + ' — ' : ''}${doc.title}`,
    retrievedAt: new Date().toISOString(),
  }));
}

export async function POST(req: Request) {
  try {
    const body: ChatRequestBody = await req.json();
    const query = normalizeQuery(body.message || '');
    const mode = body.mode || 'ru';

    const fragments: RetrievalFragment[] = [];
    const debug: any = { query };

    // RPOHV lookup
    const searchResults = await searchRpohv(query);
    debug.rpohvSearch = searchResults;
    if (searchResults.length > 0) {
      const detail = await getRpohvDetail(searchResults[0].id);
      if (detail) {
        fragments.push(detailToFragment(detail));
        debug.rpohvDetail = detail;
      }
    }

    // Regulations baseline
    fragments.push(...regulationFragments());

    // International via PubChem
    if (mode === 'intl') {
      const cid = await resolveCID(query || fragments[0]?.extractedText || '');
      debug.pubchemCid = cid;
      if (cid) {
        const summary = await fetchSummary(cid);
        debug.pubchemSummary = summary ? 'ok' : 'none';
        const fragment = summaryToFragment(cid, summary);
        if (fragment) fragments.push(fragment);
      }
    }

    const citations = fragmentsToCitations(fragments);

    const instructions = `Ты — помощник по токсикологии. Отвечай строго на русском. Используй только предоставленный контекст и не придумывай фактов. Для каждого численного норматива или ключевого утверждения добавь ссылку [^N] или (Источник N) по номеру citation. Если данных нет — прямо напиши, что в найденных источниках сведений нет.`;

    const contextBlock = fragments
      .map((frag, idx) => `Источник ${idx + 1}: ${frag.sourceName}\nURL: ${frag.url}\nФрагмент: ${frag.extractedText}`)
      .join('\n\n');

    const openai = getOpenAIClient();

    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: instructions },
        {
          role: 'system',
          content: `Доступные источники:\n${contextBlock || 'нет контекста'}`,
        },
        {
          role: 'user',
          content: `Запрос: ${query}\nФормат ответа (markdown):\n## Идентификация вещества\n## Нормативы РФ (ПДК/ОБУВ)\n## Токсичность и патогенез (по источникам)\n## International (кратко)\n## Ссылки\nВ конце добавь дисклеймер: "Не является мед. советом..."`,
        },
      ],
      temperature: 0.2,
    });

    const answer = completion.choices[0]?.message?.content || 'Не удалось получить ответ.';

    return NextResponse.json({
      answer_markdown: answer,
      citations,
      debug,
    });
  } catch (error: any) {
    console.error('API error', error);
    return NextResponse.json({ error: error.message || 'Unexpected error' }, { status: 500 });
  }
}
