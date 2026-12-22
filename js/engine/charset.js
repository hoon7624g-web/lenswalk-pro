// Older Korean sites still send EUC-KR bytes, sometimes labelled as something else.
// Shared by the browser reader and the server reader.
const labelIn = (text) => /charset\s*=\s*["']?\s*([\w-]+)/i.exec(text || '')?.[1] || '';

export function decodeText(input, contentType = '') {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), charset: 'utf-8' };
  } catch {
    // Not clean UTF-8. Compare the declared encodings by how many characters fail to decode.
  }
  const head = new TextDecoder('windows-1252').decode(bytes.subarray(0, 4096));
  let best = null;
  for (const label of [labelIn(contentType), labelIn(head), 'utf-8', 'euc-kr']) {
    let decoder;
    try {
      decoder = new TextDecoder(label || 'utf-8');
    } catch {
      continue;
    }
    const text = decoder.decode(bytes);
    const broken = text.split('\ufffd').length - 1;
    if (!best || broken < best.broken) best = { text, broken, charset: decoder.encoding };
  }
  return { text: best.text, charset: best.charset };
}
