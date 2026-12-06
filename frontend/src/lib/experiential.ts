// Session only: not uploaded to settings or persisted in a project/database.
const KEY = 'nurauto_experiential_session';
export type GatewaySettings = { enabled: boolean; key: string; model: string };
export function readGateway(): GatewaySettings {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(KEY) || '{}');
    return { enabled: parsed.enabled === true, key: typeof parsed.key === 'string' ? parsed.key : '', model: typeof parsed.model === 'string' ? parsed.model : 'gpt-6-luna' };
  } catch { return { enabled: false, key: '', model: 'gpt-6-luna' }; }
}
export function saveGateway(value: GatewaySettings): void { sessionStorage.setItem(KEY, JSON.stringify(value)); }
export function gatewayHeaders(requireModel = true): Record<string, string> {
  const { enabled, key, model } = readGateway();
  if (!enabled) return {};
  if (!key.trim()) throw new Error('Experiential API kalitini kiriting.');
  if (requireModel && !/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,119}$/.test(model.trim())) throw new Error('Experiential model ID sini kiriting.');
  return { 'X-Nurauto-Provider': 'experiential', 'X-Experiential-Key': key.trim(), 'X-Experiential-Model': model.trim() };
}
