routerAdd('POST', '/api/presenceqr/check-in', (e) => {
  const body = new DynamicModel({ sessionId: '', shortCode: '' })
  e.bindBody(body)

  if (e.auth.get('role') !== 'student') {
    throw new ForbiddenError('Seuls les étudiants peuvent pointer.')
  }

  let session
  try {
    session = body.sessionId
      ? e.app.findRecordById('sessions', body.sessionId)
      : e.app.findFirstRecordByData('sessions', 'shortCode', body.shortCode)
  } catch {
    throw new NotFoundError('Séance introuvable.')
  }

  if (session.get('status') !== 'open') {
    throw new BadRequestError('Cette séance est fermée.')
  }
  if (session.get('shortCode') !== body.shortCode) {
    throw new BadRequestError('Code de séance incorrect.')
  }
  if (session.get('groupName') !== e.auth.get('groupName')) {
    throw new ForbiddenError('Cette séance ne concerne pas ton groupe.')
  }

  const now = new Date()
  const startsAt = new Date(session.get('startsAt'))
  const endsAt = new Date(session.get('endsAt'))
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt || now < startsAt) {
    throw new BadRequestError('La séance est hors de sa plage horaire.')
  }
  const graceMinutes = Number(session.get('graceMinutes') || 0)
  const closesAt = new Date(endsAt.getTime() + graceMinutes * 60_000)
  if (now > closesAt) {
    session.set('status', 'closed')
    e.app.save(session)
    throw new BadRequestError('La séance est clôturée.')
  }

  const lateAfterMinutes = Number(session.get('lateAfterMinutes') || 0)
  const attendanceStatus = now > new Date(startsAt.getTime() + lateAfterMinutes * 60_000) ? 'late' : 'present'
  const record = new Record(e.app.findCollectionByNameOrId('attendance'))
  record.set('session', session.id)
  record.set('student', e.auth.id)
  record.set('checkedAt', now.toISOString())
  record.set('status', attendanceStatus)
  try {
    e.app.save(record)
  } catch {
    throw new BadRequestError('Ta présence est déjà enregistrée.')
  }

  return e.json(200, { success: true, checkedAt: record.get('checkedAt'), status: attendanceStatus })
}, $apis.requireAuth())

routerAdd('GET', '/api/presenceqr/sessions/{sessionId}/roster', (e) => {
  if (!['teacher', 'admin'].includes(e.auth.get('role'))) {
    throw new ForbiddenError('Accès réservé à l’équipe enseignante.')
  }

  let session
  try {
    session = e.app.findRecordById('sessions', e.request.pathValue('sessionId'))
  } catch {
    throw new NotFoundError('Séance introuvable.')
  }
  if (e.auth.get('role') !== 'admin' && session.get('teacher') !== e.auth.id) {
    throw new ForbiddenError('Tu ne peux consulter que tes propres séances.')
  }

  const students = e.app.findRecordsByFilter(
    'users',
    'role = {:role} && active = true && groupName = {:groupName}',
    'name',
    500,
    0,
    { role: 'student', groupName: session.get('groupName') }
  )
  const attendance = e.app.findRecordsByFilter(
    'attendance',
    'session = {:sessionId}',
    '',
    500,
    0,
    { sessionId: session.id }
  )
  const presentByStudent = {}
  for (const record of attendance) {
    presentByStudent[record.get('student')] = { checkedAt: record.get('checkedAt'), status: record.get('status') || 'present' }
  }

  return e.json(200, {
    session: { id: session.id, moduleName: session.get('moduleName'), groupName: session.get('groupName'), status: session.get('status'), startsAt: session.get('startsAt'), endsAt: session.get('endsAt') },
    students: students.map((student) => ({
      id: student.id,
      name: student.get('name'),
      email: student.get('email'),
      checkedAt: presentByStudent[student.id]?.checkedAt || null,
      status: presentByStudent[student.id]?.status || null,
    })),
  })
}, $apis.requireAuth())

cronAdd('presenceqr-close-expired-sessions', '* * * * *', () => {
  const openSessions = $app.findRecordsByFilter('sessions', 'status = {:status}', '', 0, 0, { status: 'open' })
  const now = Date.now()
  for (const session of openSessions) {
    const endsAt = new Date(session.get('endsAt')).getTime()
    const graceMinutes = Number(session.get('graceMinutes') || 0)
    if (!Number.isNaN(endsAt) && now > endsAt + graceMinutes * 60_000) {
      try {
        session.set('status', 'closed')
        $app.save(session)
      } catch (error) {
        console.log('Failed to auto-close session', session.id, error)
      }
    }
  }
})

routerAdd('POST', '/api/presenceqr/admin/import-users', (e) => {
  if (e.auth.get('role') !== 'admin') {
    throw new ForbiddenError('Import réservé à l’administrateur.')
  }
  const body = new DynamicModel({ csv: '' })
  e.bindBody(body)
  if (!body.csv || body.csv.length > 2_000_000) {
    throw new BadRequestError('Le fichier CSV est vide ou dépasse 2 Mo.')
  }

  let rows
  try {
    const parseCsv = (text) => {
      const parsedRows = []
      let row = []
      let value = ''
      let quoted = false
      const input = text.replace(/^\uFEFF/, '')

      for (let i = 0; i < input.length; i++) {
        const char = input[i]
        if (quoted && char === '"' && input[i + 1] === '"') {
          value += '"'
          i++
        } else if (char === '"') {
          quoted = !quoted
        } else if (!quoted && char === ',') {
          row.push(value.trim())
          value = ''
        } else if (!quoted && (char === '\n' || char === '\r')) {
          row.push(value.trim())
          value = ''
          if (row.some((cell) => cell !== '')) parsedRows.push(row)
          row = []
          if (char === '\r' && input[i + 1] === '\n') i++
        } else {
          value += char
        }
      }
      row.push(value.trim())
      if (row.some((cell) => cell !== '')) parsedRows.push(row)
      if (quoted) throw new BadRequestError('Le fichier CSV contient un guillemet non fermé.')
      return parsedRows
    }
    rows = parseCsv(body.csv)
  } catch (error) {
    throw new BadRequestError(error.message)
  }
  if (rows.length < 2) throw new BadRequestError('Le CSV doit contenir une en-tête et au moins une ligne.')

  const aliases = { nom: 'name', name: 'name', email: 'email', 'adresse e-mail': 'email', 'adresse email': 'email', groupe: 'group', group: 'group', role: 'role', 'rôle': 'role' }
  const headers = rows[0].map((cell) => aliases[cell.trim().toLowerCase()] || cell.trim().toLowerCase())
  const required = ['name', 'email']
  const missing = required.filter((header) => !headers.includes(header))
  if (missing.length) throw new BadRequestError(`Colonnes manquantes : ${missing.join(', ')}`)
  const index = Object.fromEntries(headers.map((header, position) => [header, position]))
  const result = []

  for (let i = 1; i < rows.length; i++) {
    const cells = rows[i]
    const rowNumber = i + 1
    const name = (cells[index.name] || '').trim()
    const email = (cells[index.email] || '').trim().toLowerCase()
    const groupName = (cells[index.group] || '').trim()
    const role = (cells[index.role] || 'student').trim().toLowerCase() || 'student'

    if (!name || !email || !email.includes('@')) {
      result.push({ row: rowNumber, ok: false, email, message: 'Nom ou adresse e-mail invalide.' })
      continue
    }
    if (!['student', 'teacher', 'admin'].includes(role)) {
      result.push({ row: rowNumber, ok: false, email, message: 'Rôle attendu : student, teacher ou admin.' })
      continue
    }
    if (role === 'student' && !groupName) {
      result.push({ row: rowNumber, ok: false, email, message: 'Le groupe est obligatoire pour un étudiant.' })
      continue
    }

    try {
      let record
      let initialPassword = ''
      try {
        record = e.app.findFirstRecordByData('users', 'email', email)
      } catch {
        record = new Record(e.app.findCollectionByNameOrId('users'))
        initialPassword = $security.randomString(20)
        record.set('email', email)
        record.set('password', initialPassword)
        record.set('passwordConfirm', initialPassword)
      }
      record.set('name', name)
      record.set('groupName', groupName)
      record.set('role', role)
      record.set('active', true)
      e.app.save(record)
      result.push({ row: rowNumber, ok: true, email, role, initialPassword, message: initialPassword ? 'Compte créé.' : 'Compte mis à jour.' })
    } catch {
      result.push({ row: rowNumber, ok: false, email, message: 'La ligne n’a pas pu être enregistrée. Vérifie les doublons et les champs.' })
    }
  }

  return e.json(200, { results: result, created: result.filter((item) => item.ok && item.initialPassword).length, rejected: result.filter((item) => !item.ok).length })
}, $apis.requireAuth())

routerAdd('GET', '/api/presenceqr/sessions/{sessionId}/risk-inputs', (e) => {
  if (e.auth.get('role') !== 'teacher') {
    throw new ForbiddenError('La suggestion IA est réservée à l’enseignant.')
  }

  let session
  try {
    session = e.app.findRecordById('sessions', e.request.pathValue('sessionId'))
  } catch {
    throw new NotFoundError('Séance introuvable.')
  }
  if (session.get('teacher') !== e.auth.id) {
    throw new ForbiddenError('Tu ne peux consulter que tes propres séances.')
  }

  const students = e.app.findRecordsByFilter(
    'users',
    'role = {:role} && active = true && groupName = {:groupName}',
    'name',
    500,
    0,
    { role: 'student', groupName: session.get('groupName') }
  )
  const previousSessions = e.app.findRecordsByFilter(
    'sessions',
    'module = {:moduleId} && group = {:groupId} && startsAt < {:startsAt} && status = {:status}',
    '-startsAt',
    8,
    0,
    { moduleId: session.get('module'), groupId: session.get('group'), startsAt: session.get('startsAt'), status: 'closed' }
  )
  const hour = new Date(session.get('startsAt')).getUTCHours()
  const features = []
  for (const student of students) {
    const history = []
    for (const previous of previousSessions) {
      let present = false
      try {
        e.app.findFirstRecordByFilter('attendance', 'session = {:sessionId} && student = {:studentId}', { sessionId: previous.id, studentId: student.id })
        present = true
      } catch {
        present = false
      }
      history.push(present)
    }
    let absenceStreak = 0
    for (const present of history) {
      if (present) break
      absenceStreak++
    }
    features.push({
      id: student.id,
      name: student.get('name'),
      recentPresenceRate: history.length ? history.filter(Boolean).length / history.length : 0.5,
      absenceStreak,
      slotEarly: hour < 10 ? 1 : 0,
      slotLate: hour >= 18 ? 1 : 0,
      historySessions: history.length,
    })
  }
  return e.json(200, { students: features, source: 'local synthetic model features; scores are calculated in the browser' })
}, $apis.requireAuth())
