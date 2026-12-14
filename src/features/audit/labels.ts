const ENTITY: Record<string, string> = {
  appointment: 'Захиалга',
  booking_rules: 'Захиалгын дүрэм',
  branch: 'Салбар',
  bundle: 'Багц',
  clinic: 'Эмнэлгийн мэдээлэл',
  doctor_hours: 'Эмчийн цаг',
  doctor_schedule: 'Эмчийн хуваарь',
  file: 'Файл',
  holiday: 'Амралтын өдөр',
  invite: 'Урилга',
  invoice: 'Нэхэмжлэх',
  material: 'Бараа',
  patient: 'Өвчтөн',
  payment: 'Төлбөр',
  plan: 'Эмчилгээний төлөвлөгөө',
  refund: 'Буцаалт',
  refund_request: 'Буцаалтын хүсэлт',
  room: 'Өрөө',
  service: 'Үйлчилгээ',
  settings: 'Тохиргоо',
  staff: 'Ажилтан',
  stock: 'Агуулах',
  tooth: 'Шүд',
  visit: 'Үзлэг',
};

const VERB: Record<string, string> = {
  apply: 'хүчинтэй болсон',
  approve: 'зөвшөөрсөн',
  cancel: 'цуцалсан',
  create: 'нэмсэн',
  create_first_admin: 'анхны админ үүссэн',
  create_from_invite: 'урилгаар нэвтэрсэн',
  deactivate: 'ажлаас гарсан, эрх хаасан',
  download: 'татсан',
  export: 'экспорт хийсэн',
  finish: 'дууссан',
  link_account: 'бүртгэл холбосон',
  move: 'шилжүүлсэн',
  no_show: 'ирээгүй гэж тэмдэглэсэн',
  note: 'тэмдэглэл бичсэн',
  ready: 'бэлэн болгосон',
  receipt: 'орлого авсан',
  reject: 'татгалзсан',
  remove: 'хассан',
  revoke: 'цуцалсан',
  room_change: 'өрөө сольсон',
  schedule: 'товлосон',
  set: 'тохируулсан',
  share: 'хуваалцсан',
  start: 'эхэлсэн',
  status: 'төлөв өөрчилсөн',
  step_create: 'алхам нэмсэн',
  step_status: 'алхмын төлөв өөрчилсөн',
  update: 'өөрчилсөн',
  view: 'үзсэн',
  void: 'хүчингүй болгосон',
};

/** "refund.create" -> "Буцаалт: нэмсэн". Unknown codes stay readable as they are. */
export function auditLabel(action: string): string {
  const dot = action.indexOf('.');
  if (dot < 0) return action;
  const entity = ENTITY[action.slice(0, dot)];
  const verb = VERB[action.slice(dot + 1)];
  return entity && verb ? `${entity}: ${verb}` : action;
}
