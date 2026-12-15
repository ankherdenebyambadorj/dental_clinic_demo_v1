/**
 * The admin's live preview of the reminder SMS. Mirrors server/features/notify/sms-text.ts
 * (a unit test keeps the two in step); the server renders and counts the real message.
 */
const GSM = /^[\n\r !"#$%&'()*+,\-./0-9:;<=>?@A-Z_a-z£¥èéùìòÇØøÅåΔΦΓΛΩΠΨΣΘΞÆæßÉ¡ÄÖÑÜ§¿äöñüà]*$/;

export function segmentsOf(text: string): number {
  const gsm = GSM.test(text);
  const length = [...text].length;
  if (length === 0) return 0;
  return length <= (gsm ? 160 : 70) ? 1 : Math.ceil(length / (gsm ? 153 : 67));
}

export function smsPreview(template: string, clinic: string, phone: string): { text: string; segments: number } {
  const text = template
    .replaceAll('{нэр}', 'Болд')
    .replaceAll('{огноо}', '2026.12.15')
    .replaceAll('{цаг}', '10:00')
    .replaceAll('{эмнэлэг}', clinic)
    .replaceAll('{утас}', phone)
    .replace(/\s+/g, ' ')
    .trim();
  return { text, segments: segmentsOf(text) };
}
