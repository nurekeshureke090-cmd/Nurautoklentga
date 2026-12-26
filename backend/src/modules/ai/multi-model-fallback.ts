// Ko'p modellar bilan ishlash uchun yangi funksiya
// FREE_AI_MODELS=model1,model2,model3 (vergul bilan ajratilgan)

export async function freeOpenAiChatMultiModel(
  systemPrompt: string,
  userPrompt: string,
  options: { temperature?: number; maxOutputTokens?: number; topP?: number; timeoutMs?: number } = {},
): Promise<GenerateResponse | null> {
  const resolved = resolveFreeAi(
    process.env.FREE_AI_URL,
    process.env.FREE_AI_MODEL,
    process.env.CLOUDFLARE_ACCOUNT_ID,
  );
  const base = resolved.url;
  const key = (process.env.FREE_AI_KEY ?? '').trim();
  const effectiveKey = key || (resolved.preset === 'groq' ? groqKey() : '');
  if (!base || !effectiveKey) return null;

  // Ko'p modellar ro'yxati
  const modelsEnv = (process.env.FREE_AI_MODELS ?? '').trim();
  const modelsList = modelsEnv
    ? modelsEnv.split(',').map(m => m.trim()).filter(m => m.length > 0)
    : [resolved.model || 'meta-llama/llama-3.3-70b-instruct:free'];

  let lastError = '';

  for (let i = 0; i < modelsList.length; i++) {
    const model = modelsList[i];
    try {
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${effectiveKey}` },
        signal: AbortSignal.timeout(options.timeoutMs ?? 120_000),
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: options.temperature ?? 0.7,
          max_tokens: options.maxOutputTokens ?? 4096,
        }),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        lastError = `Model "${model}" (${res.status}): ${body.slice(0, 120)}`;
        if (i < modelsList.length - 1) {
          console.warn(`Model ${i + 1}/${modelsList.length} "${model}" ishlamadi - keyingisi`);
          continue;
        }
        throw new Error(lastError);
      }

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      };
      const text = json.choices?.[0]?.message?.content ?? '';
      if (!text) {
        lastError = `Model "${model}" bo'sh javob`;
        if (i < modelsList.length - 1) continue;
        throw new Error(lastError);
      }

      console.log(`FREE_AI model ${i + 1}/${modelsList.length}: ${model} ✓`);
      return {
        text,
        usage: {
          promptTokens: json.usage?.prompt_tokens ?? 0,
          candidatesTokens: json.usage?.completion_tokens ?? 0,
          totalTokens: json.usage?.total_tokens ?? 0,
        },
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (i < modelsList.length - 1) {
        console.warn(`Model ${i + 1}/${modelsList.length} xato - keyingisi`);
        continue;
      }
      throw new Error(`Bepul AI ishlamadi: ${lastError}`);
    }
  }

  throw new Error(`Barcha ${modelsList.length} ta model ishlamadi`);
}
