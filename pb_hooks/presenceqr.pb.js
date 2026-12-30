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
