// Calendar feed (iCal) for RSK gigs.
// Usage: /api/cal?t=<token>  — token comes from the calendar_feeds table.
const SUPA_URL = 'https://bqmktejmudhnkypatawn.supabase.co';
const SUPA_KEY = 'sb_publishable_XkAA4IjFDnYy10vl9zuj3g_fcX8ZYag';

const esc = s => String(s ?? '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
const pad = n => String(n).padStart(2, '0');
const d8 = d => d.replace(/-/g, '');
const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const t6 = t => t.slice(0, 8).replace(/:/g, '').padEnd(6, '0');

// fold long lines to 75 octets (RFC 5545)
function fold(line) {
  const out = []; let cur = ''; let len = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (len + b > 73) { out.push(cur); cur = ' ' + ch; len = 1 + b; } else { cur += ch; len += b; }
  }
  out.push(cur); return out.join('\r\n');
}

// DJs who get an automatic "issue an invoice" reminder the day after each gig (starting with Assaf)
const INVOICE_DJS = /assaf|אסף/i;

const LOG = [
  ['set_time', '🎧 Set'], ['flight_in', '✈️ Flight in'], ['arrival_at', 'Landing'], ['flight_out', '✈️ Flight out'],
  ['departure_at', 'Departure'], ['hotel', '🏨 Hotel'], ['pickup', '🚐 Pickup'], ['local_contact', '📞 Local contact'],
];

module.exports = async (req, res) => {
  const token = String((req.query && req.query.t) || '').replace(/[^a-f0-9]/gi, '');
  if (!token) { res.status(400).send('missing token'); return; }
  let rows;
  try {
    const r = await fetch(SUPA_URL + '/rest/v1/rpc/gig_feed', {
      method: 'POST',
      headers: { apikey: SUPA_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_token: token }),
    });
    rows = await r.json();
    if (!Array.isArray(rows)) throw new Error('bad response');
  } catch (e) { res.status(502).send('feed error'); return; }

  const label = rows[0]?.feed_label || 'Gigs';
  const all = rows[0]?.feed_all;
  const calName = all ? 'RSK – All Gigs' : `${label} – Gigs`;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const today = addDays(new Date().toISOString().slice(0, 10), -1);

  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//RSK Booking//Gigs//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(calName)}`, 'X-WR-TIMEZONE:Asia/Jerusalem', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'];

  for (const g of rows) {
    const first = (g.artist || '').split(' ')[0];
    const title = (g.title || '').trim() || 'Gig';
    const summary = all ? `${first}: ${title}` : `🎧 ${title}`;
    const lg = g.logistics || {};
    const desc = [];
    if (all) desc.push(`DJ: ${g.artist}`);
    if (g.start_time) desc.push(`Start: ${g.start_time.slice(0, 5)}${g.end_time ? '–' + g.end_time.slice(0, 5) : ''}`);
    for (const [k, lab] of LOG) if (lg[k]) desc.push(`${lab}: ${lg[k]}`);
    if (g.contact_name || g.contact_phone) desc.push(`Contact: ${[g.contact_name, g.contact_phone].filter(Boolean).join(' ')}`.trim());
    if (g.notes) desc.push('', g.notes);

    L.push('BEGIN:VEVENT', `UID:${g.id}@rskbooking.com`, `DTSTAMP:${stamp}`, fold(`SUMMARY:${esc(summary)}`));
    if (g.start_time) {
      L.push(`DTSTART:${d8(g.date)}T${t6(g.start_time)}`);
      if (g.end_time) {
        const endDate = g.end_time < g.start_time ? addDays(g.date, 1) : g.date;
        L.push(`DTEND:${d8(endDate)}T${t6(g.end_time)}`);
      } else L.push('DURATION:PT3H');
      // reminders: day before + 3 hours before
      L.push('BEGIN:VALARM', 'ACTION:DISPLAY', fold(`DESCRIPTION:${esc('מחר: ' + title)}`), 'TRIGGER:-P1D', 'END:VALARM');
      L.push('BEGIN:VALARM', 'ACTION:DISPLAY', fold(`DESCRIPTION:${esc('בעוד 3 שעות: ' + title)}`), 'TRIGGER:-PT3H', 'END:VALARM');
    } else {
      L.push(`DTSTART;VALUE=DATE:${d8(g.date)}`, `DTEND;VALUE=DATE:${d8(addDays(g.date, 1))}`);
      // all-day: 10:00 the day before + 10:00 on the day
      L.push('BEGIN:VALARM', 'ACTION:DISPLAY', fold(`DESCRIPTION:${esc('מחר: ' + title)}`), 'TRIGGER:-PT14H', 'END:VALARM');
      L.push('BEGIN:VALARM', 'ACTION:DISPLAY', fold(`DESCRIPTION:${esc('היום: ' + title)}`), 'TRIGGER:PT10H', 'END:VALARM');
    }
    if (g.location) L.push(fold(`LOCATION:${esc(g.location)}`));
    if (desc.length) L.push(fold(`DESCRIPTION:${esc(desc.join('\n'))}`));
    L.push('TRANSP:OPAQUE', 'END:VEVENT');

    // invoice reminder: the day after the gig at 12:00 (only for DJs in INVOICE_DJS, only upcoming gigs)
    if (!all && INVOICE_DJS.test(g.artist || '') && g.date >= today) {
      const day = addDays(g.date, 1);
      const who = (g.contact_name || '').trim();
      const fd = g.date.split('-').reverse().join('.');
      const idesc = [`על הגיג: ${title} (${fd})`, ...(who ? [`למי: ${who}`] : []), '', 'מורנינג / חשבונית ירוקה:', 'https://app.greeninvoice.co.il'];
      L.push('BEGIN:VEVENT', `UID:${g.id}-invoice@rskbooking.com`, `DTSTAMP:${stamp}`, fold(`SUMMARY:${esc('🧾 להוציא חשבונית – ' + title)}`),
        `DTSTART:${d8(day)}T120000`, 'DURATION:PT15M',
        'BEGIN:VALARM', 'ACTION:DISPLAY', fold(`DESCRIPTION:${esc('להוציא חשבונית: ' + title)}`), 'TRIGGER:PT0M', 'END:VALARM',
        fold(`DESCRIPTION:${esc(idesc.join('\n'))}`), 'URL:https://app.greeninvoice.co.il', 'TRANSP:TRANSPARENT', 'END:VEVENT');
    }
  }
  L.push('END:VCALENDAR');

  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `inline; filename="${calName.replace(/[^A-Za-z0-9 ]/g, '').trim() || 'gigs'}.ics"`);
  res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=600');
  res.status(200).send(L.join('\r\n') + '\r\n');
};
