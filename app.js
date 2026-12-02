const $ = id => document.getElementById(id)
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const pad = n => String(n).padStart(2, '0')
const st = { salon: null, cat: null, svc: null, mstr: 0, day: null, slot: null, days: [], note: '', booked: null }
const IDS = ['step-svc', 'step-dt', 'step-form', 'step-ok']

const api = async (u, body) => {
  try {
    const r = await fetch(u, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined)
    return { status: r.status, data: await r.json().catch(() => null) }
  } catch { return { status: 0, data: null } }
}

const dur = m => m >= 60 ? `${Math.floor(m / 60)} ч${m % 60 ? ` ${m % 60} мин` : ''}` : `${m} мин`
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
const long = s => parse(s).toLocaleDateString('ru', { weekday: 'long', day: 'numeric', month: 'long' })
const clock = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`
const mname = id => st.salon.masters.find(m => m.id === id)?.name || ''

const setStep = n => {
  IDS.forEach((id, i) => $(id).classList.toggle('act', i + 1 === n))
  document.body.dataset.step = n
  document.querySelectorAll('#steps span').forEach(s => { const k = +s.dataset.s; s.classList.toggle('on', k === n); s.classList.toggle('past', k < n) })
  $('steps').style.display = n === 4 ? 'none' : ''
  window.scrollTo({ top: 0 })
}
const goSvc = () => setStep(1)
const goDt = () => setStep(2)

const init = async () => {
  const { data } = await api('api/salon')
  if (!data) { $('list').innerHTML = '<p class="hint">Не удалось загрузить услуги. Обновите страницу.</p>'; return }
  st.salon = data
  st.cat = data.categories[0].id
  $('ig').href = `https://instagram.com/${data.instagram}`
  $('where').textContent = `${data.city} · ${data.hours}`
  $('gal').innerHTML = data.photos.map(p => `<img src="${esc(p)}" alt="" loading="lazy">`).join('')
  $('f').innerHTML = `${esc(data.address)}<br>${esc(data.hours)}<br><a href="https://instagram.com/${esc(data.instagram)}" target="_blank" rel="noopener">@${esc(data.instagram)}</a>`
  renderChips()
  renderList()
  document.body.dataset.step = 1
}

const renderChips = () => {
  $('chips').innerHTML = st.salon.categories.map(c => `<button type="button" class="chip${c.id === st.cat ? ' on' : ''}" data-c="${esc(c.id)}">${esc(c.name)}</button>`).join('')
}
$('chips').onclick = e => { const b = e.target.closest('.chip'); if (!b) return; st.cat = b.dataset.c; renderChips(); renderList() }

const renderList = () => {
  const c = st.salon.categories.find(x => x.id === st.cat)
  $('list').innerHTML = c.services.map(s => `<button type="button" class="svc" data-s="${s.id}"><b>${esc(s.name)}</b><small>${dur(s.min)}</small><span class="pr">${esc(s.price)} €</span></button>`).join('')
}
$('list').onclick = e => { const b = e.target.closest('.svc'); if (b) selSvc(+b.dataset.s) }

const selSvc = async id => {
  st.svc = st.salon.categories.flatMap(c => c.services).find(s => s.id === id)
  st.mstr = 0; st.day = null; st.slot = null; st.note = ''
  $('chosen').innerHTML = `<b>${esc(st.svc.name)}</b><span>${dur(st.svc.min)} · ${esc(st.svc.price)} €</span>`
  renderMasters()
  setStep(2)
  await loadSlots()
}

const renderMasters = () => {
  const list = st.salon.masters.filter(m => st.svc.masters.includes(m.id))
  const one = (id, name, ch) => `<button type="button" class="m${st.mstr === id ? ' on' : ''}" data-m="${id}"><span class="av">${esc(ch)}</span><span>${esc(name)}</span></button>`
  $('mstrs').innerHTML = one(0, 'Любой', '✦') + list.map(m => one(m.id, m.name.split(' ')[0] === 'Мастер' ? m.name : m.name.split(' ')[0], m.name[0])).join('')
}
$('mstrs').onclick = async e => { const b = e.target.closest('.m'); if (!b) return; st.mstr = +b.dataset.m; st.day = null; st.note = ''; renderMasters(); await loadSlots() }

const loadSlots = async () => {
  $('slots').innerHTML = '<p class="none">Ищем свободное время…</p>'
  const q = `api/slots?service=${st.svc.id}&day=${ymd(new Date())}&days=14${st.mstr ? `&master=${st.mstr}` : ''}`
  const { data } = await api(q)
  st.days = data || []
  if (!st.day) st.day = st.days.find(d => d.slots.length)?.day || null
  renderCal()
  renderSlots()
}

const renderCal = () => {
  $('cal').innerHTML = st.days.map(d => {
    const dt = parse(d.day)
    const has = d.slots.length > 0
    return `<button type="button" class="d${d.day === st.day ? ' on' : ''}${has ? '' : ' off'}" data-d="${d.day}"${has ? '' : ' disabled'}><small>${dt.toLocaleDateString('ru', { weekday: 'short' })}</small><b>${dt.getDate()}</b></button>`
  }).join('')
  $('cal').querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' })
}
$('cal').onclick = e => { const b = e.target.closest('.d'); if (!b || b.disabled) return; st.day = b.dataset.d; st.note = ''; renderCal(); renderSlots() }

const renderSlots = () => {
  const d = st.days.find(x => x.day === st.day)
  const note = st.note ? `<p class="none" style="color:#b0463b">${esc(st.note)}</p>` : ''
  if (!d) { $('slots').innerHTML = `${note}<p class="none">Свободного времени пока нет. Попробуйте другого мастера или напишите нам в Instagram.</p>`; return }
  $('slots').innerHTML = note + d.slots.map(s => `<button type="button" class="t" data-t="${s.min}">${esc(s.time)}</button>`).join('')
}
$('slots').onclick = e => {
  const b = e.target.closest('.t'); if (!b) return
  st.slot = st.days.find(x => x.day === st.day).slots.find(s => s.min === +b.dataset.t)
  renderSum()
  $('err').textContent = ''
  setStep(3)
}

const who = () => st.mstr || st.slot.masters[0]

const renderSum = () => {
  $('sum').innerHTML = `<b>${esc(st.svc.name)}</b><span>${esc(long(st.day))}, ${esc(st.slot.time)}</span><span>Мастер: ${esc(mname(who()))} · ${dur(st.svc.min)} · ${esc(st.svc.price)} €</span>`
}

$('book-f').onsubmit = async e => {
  e.preventDefault()
  const name = $('n').value.trim(), phone = $('p').value.trim()
  $('n').classList.toggle('bad', name.length < 2)
  $('p').classList.toggle('bad', phone.replace(/\D/g, '').length < 7)
  if (name.length < 2) return void ($('err').textContent = 'Введите имя')
  if (phone.replace(/\D/g, '').length < 7) return void ($('err').textContent = 'Введите номер телефона')
  $('err').textContent = ''
  $('go').disabled = true
  const src = (new URLSearchParams(location.search).get('src') || 'link').replace(/[^\w-]/g, '').slice(0, 30) || 'link'
  const { status, data } = await api('api/book', { service: st.svc.id, master: who(), day: st.day, min: st.slot.min, name, phone, src })
  $('go').disabled = false
  if (status === 409) { st.note = 'Это время только что заняли. Выберите другое.'; setStep(2); return loadSlots() }
  if (!data?.id) return void ($('err').textContent = 'Не получилось записаться. Попробуйте ещё раз.')
  st.booked = { id: data.id, master: who(), day: st.day, slot: st.slot, svc: st.svc }
  $('ok-d').innerHTML = `<b>${esc(st.svc.name)}</b><span>${esc(long(st.day))}, ${esc(st.slot.time)}</span><span>Мастер: ${esc(mname(st.booked.master))}</span><span>${esc(st.salon.address)}</span>`
  $('bot-c').innerHTML = data.bot
    ? `<a class="btn tg wide" href="${esc(data.bot)}" target="_blank" rel="noopener">Напомнить мне за день до процедуры</a>`
    : '<button class="btn wide" type="button" disabled>Напоминания подключатся после настройки</button>'
  setStep(4)
}

$('ics').onclick = () => {
  const b = st.booked
  const t = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`
  const s = parse(b.day); s.setMinutes(b.slot.min)
  const e = new Date(s.getTime() + b.svc.min * 6e4)
  const txt = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//AMOR BEAUTY STUDIO//RU', 'BEGIN:VEVENT', `UID:amor-${b.id}@amor`, `DTSTAMP:${t(new Date())}`, `DTSTART:${t(s)}`, `DTEND:${t(e)}`, `SUMMARY:${b.svc.name} · AMOR BEAUTY STUDIO`, `LOCATION:${st.salon.address}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([txt], { type: 'text/calendar' }))
  a.download = 'amor-zapis.ics'
  a.click()
}

init()
