/* Who is using the Workshop, told to it with every request. Printers belong to a person, and printing is only for someone near the printer,
   so the Workshop needs a lasting id for them, their name, and the internet address they came from.
   The id is made from the sign-in, and the sign-in itself never goes along. The same person has the same id in every brand's library.
   A preview as a client and the Studio key are nobody: neither may own a printer or print. */
export async function workshopPerson(me, req, fallback = '') {
  const h = {}, ip = req.headers.get('cf-connecting-ip'); if (ip) h['x-workshop-ip'] = ip;
  const who = me && !me.testing && !me.api ? String(me.email || '').trim().toLowerCase() : ''; if (!who) return h;
  const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('workshop-person:' + who)));
  h['x-workshop-person'] = 'person:' + [...b.slice(0, 16)].map((x) => x.toString(16).padStart(2, '0')).join('');
  const name = String(me.name || fallback || '').trim().slice(0, 80); if (name) h['x-workshop-person-name'] = encodeURIComponent(name.isWellFormed && !name.isWellFormed() ? name.toWellFormed() : name);
  return h;
}
