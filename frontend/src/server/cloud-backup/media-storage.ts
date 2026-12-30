import { Binary } from 'mongodb';

// Preserve the existing authenticated v1 envelope byte-for-byte, including
// the IV and authentication tag. Only the outer storage representation changes.
export function readMedia(value: string | Binary): string {
  if(typeof value==='string') return value;
  const bytes=Buffer.from(value.value());
  if(bytes.length<29) throw Error('INVALID_MEDIA');
  return ['v1',bytes.subarray(0,12).toString('base64'),bytes.subarray(12,28).toString('base64'),bytes.subarray(28).toString('base64')].join(':');
}
export function storeMedia(sealed:string): Binary {
  const fields=sealed.split(':');
  if(fields.length!==4 || fields[0]!=='v1') throw Error('INVALID_MEDIA');
  const binary=new Binary(Buffer.concat(fields.slice(1).map(x=>Buffer.from(x,'base64'))));
  if(readMedia(binary)!==sealed) throw Error('INVALID_MEDIA');
  return binary;
}
