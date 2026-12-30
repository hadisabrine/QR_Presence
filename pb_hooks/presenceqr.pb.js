routerAdd('POST', '/api/presenceqr/check-in', (e) => {
  const body = new DynamicModel({ sessionId: '', shortCode: '' })
  e.bindBody(body)

  if (e.auth.get('role') !== 'student') {
    throw new ForbiddenError('Seuls les étudiants peuvent pointer.')
  }

  let session
  try {
    session = e.app.findRecordById('sessions', body.sessionId)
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
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || now < startsAt || now > endsAt) {
    throw new BadRequestError('La séance est hors de sa plage horaire.')
  }

  const record = new Record(e.app.findCollectionByNameOrId('attendance'))
  record.set('session', session.id)
  record.set('student', e.auth.id)
  record.set('checkedAt', now.toISOString())
  try {
    e.app.save(record)
  } catch {
    throw new BadRequestError('Ta présence est déjà enregistrée.')
  }

  return e.json(200, { success: true, checkedAt: record.get('checkedAt') })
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
    presentByStudent[record.get('student')] = record.get('checkedAt')
  }

  return e.json(200, {
    session: { id: session.id, moduleName: session.get('moduleName'), groupName: session.get('groupName'), status: session.get('status'), startsAt: session.get('startsAt'), endsAt: session.get('endsAt') },
    students: students.map((student) => ({
      id: student.id,
      name: student.get('name'),
      email: student.get('email'),
      checkedAt: presentByStudent[student.id] || null,
    })),
  })
}, $apis.requireAuth())
