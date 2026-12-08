// Crea avisos para el Calendario del iPhone (archivos .ics).
// El Calendario se encarga de mandar la notificación aunque la app esté cerrada.

const pad = n => String(n).padStart(2, '0');
const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
const ymd = iso => iso.replace(/-/g, '');
const nextDay = iso => {
  const [y, m, d] = iso.split('-').map(Number), t = new Date(y, m - 1, d + 1);
  return `${t.getFullYear()}${pad(t.getMonth() + 1)}${pad(t.getDate())}`;
};
const txt = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const RULE = { week: 'WEEKLY', month: 'MONTHLY', year: 'YEARLY' };

// Aviso X días antes a una hora concreta. El evento empieza a las 00:00 del día de la renovación,
// así que el aviso va "N minutos antes/después" de ese momento.
function alarm(days, time, text) {
  const [h, m] = time.split(':').map(Number);
  const mins = -days * 1440 + h * 60 + m;
  return ['BEGIN:VALARM', `TRIGGER:${mins < 0 ? '-' : ''}PT${Math.abs(mins)}M`, 'ACTION:DISPLAY', `DESCRIPTION:${txt(text)}`, 'END:VALARM'];
}
const whenText = d => (d === 0 ? 'Hoy' : d === 1 ? 'Mañana' : d === 7 ? 'En una semana' : `En ${d} días`);

// Evento de día completo que se repite, con los avisos que elijas (por defecto, 1 día antes y el mismo día a las 9:00)
export function subEvent(sub, amount) {
  const r = sub.remind || { days: [1, 0], time: '09:00' };
  return [
    'BEGIN:VEVENT',
    `UID:sub-${sub.id}@gastos`,
    `DTSTAMP:${stamp()}`,
    `DTSTART;VALUE=DATE:${ymd(sub.next)}`,
    `DTEND;VALUE=DATE:${nextDay(sub.next)}`,
    `RRULE:FREQ=${RULE[sub.freq]}`,
    `SUMMARY:${txt(sub.inc ? `Cobro ${sub.name} · ${amount}` : `Renovación ${sub.name} · ${amount}`)}`,
    `DESCRIPTION:${txt(sub.inc ? `Hoy cobras ${sub.name} (${amount}). Márcalo como recibido en Gastos.` : `Hoy se renueva ${sub.name} (${amount}). Márcalo como pagado en Gastos.`)}`,
    ...r.days.flatMap(d => alarm(d, r.time, `${whenText(d)} ${sub.inc ? 'cobras' : 'se renueva'} ${sub.name} (${amount})`)),
    'END:VEVENT',
  ];
}

// Recordatorio diario para apuntar los gastos
export function dailyEvent(time) {
  const [h, m] = time.split(':'), d = new Date();
  return [
    'BEGIN:VEVENT',
    'UID:recordatorio-diario@gastos',
    `DTSTAMP:${stamp()}`,
    `DTSTART:${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(h)}${pad(m)}00`,
    'DURATION:PT5M',
    'RRULE:FREQ=DAILY',
    'SUMMARY:Apuntar los gastos del día',
    'DESCRIPTION:Abre Gastos y apunta lo que has gastado hoy.',
    'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:¿Has apuntado tus gastos de hoy?', 'END:VALARM',
    'END:VEVENT',
  ];
}

export const ics = events => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Gastos//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
  ...events.flat(), 'END:VCALENDAR'].join('\r\n');

// En el iPhone abre la ventana de "Añadir al Calendario"; en el ordenador lo descarga
export function openIcs(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  if (!/iPhone|iPad|iPod/.test(navigator.userAgent)) a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
