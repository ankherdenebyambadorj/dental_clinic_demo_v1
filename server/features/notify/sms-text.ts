/** Placeholders the admin can use in the reminder template. */
export const SMS_PLACEHOLDERS = ['{нэр}', '{огноо}', '{цаг}', '{эмнэлэг}', '{утас}'] as const;

export const DEFAULT_SMS_TEMPLATE =
  'Сайн байна уу, {нэр}. Таныг {огноо}-ны {цаг}-д {эмнэлэг} хүлээж байна. Өөрчлөх бол {утас}.';

export function renderSms(
  template: string,
  v: { firstName: string; date: string; time: string; clinic: string; phone: string },
): string {
  return template
    .replaceAll('{нэр}', v.firstName)
    .replaceAll('{огноо}', v.date)
    .replaceAll('{цаг}', v.time)
    .replaceAll('{эмнэлэг}', v.clinic)
    .replaceAll('{утас}', v.phone)
    .replace(/\s+/g, ' ')
    .trim();
}

const GSM = /^[\n\r !"#$%&'()*+,\-./0-9:;<=>?@A-Z_a-z£¥èéùìòÇØøÅåΔΦΓΛΩΠΨΣΘΞÆæßÉ¡ÄÖÑÜ§¿äöñüà]*$/;

/** How many SMS parts a text costs: 160/153 Latin (GSM-7), 70/67 for Cyrillic (UCS-2). */
export function smsSegments(text: string): number {
  const gsm = GSM.test(text);
  const single = gsm ? 160 : 70;
  const part = gsm ? 153 : 67;
  const length = [...text].length;
  if (length === 0) return 0;
  return length <= single ? 1 : Math.ceil(length / part);
}
