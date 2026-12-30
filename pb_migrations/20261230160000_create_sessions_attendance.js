migrate((app) => {
  const users = app.findCollectionByNameOrId('users')
  const sessions = new Collection({
    type: 'base',
    name: 'sessions',
    listRule: 'teacher = @request.auth.id || (@request.auth.role = "student" && status = "open" && groupName = @request.auth.groupName)',
    viewRule: 'teacher = @request.auth.id || (@request.auth.role = "student" && status = "open" && groupName = @request.auth.groupName)',
    createRule: '@request.auth.role = "teacher" && @request.body.teacher = @request.auth.id',
    updateRule: 'teacher = @request.auth.id',
    deleteRule: null,
    fields: [
      { type: 'text', name: 'moduleName', required: true, max: 120 },
      { type: 'text', name: 'groupName', required: true, max: 80 },
      { type: 'relation', name: 'teacher', required: true, collectionId: users.id, cascadeDelete: false, maxSelect: 1 },
      { type: 'date', name: 'startsAt', required: true },
      { type: 'date', name: 'endsAt', required: true },
      { type: 'text', name: 'shortCode', required: true, min: 6, max: 6 },
      { type: 'select', name: 'status', required: true, maxSelect: 1, values: ['planned', 'open', 'closed'] },
    ],
    indexes: [
      'CREATE UNIQUE INDEX idx_sessions_short_code ON sessions (shortCode)',
      'CREATE INDEX idx_sessions_teacher_status ON sessions (teacher, status)',
    ],
  })
  app.save(sessions)

  const attendance = new Collection({
    type: 'base',
    name: 'attendance',
    listRule: '@request.auth.role = "admin" || (session.teacher = @request.auth.id) || student = @request.auth.id',
    viewRule: '@request.auth.role = "admin" || (session.teacher = @request.auth.id) || student = @request.auth.id',
    createRule: null,
    updateRule: null,
    deleteRule: null,
    fields: [
      { type: 'relation', name: 'session', required: true, collectionId: sessions.id, cascadeDelete: false, maxSelect: 1 },
      { type: 'relation', name: 'student', required: true, collectionId: users.id, cascadeDelete: false, maxSelect: 1 },
      { type: 'date', name: 'checkedAt', required: true },
    ],
    indexes: [
      'CREATE UNIQUE INDEX idx_attendance_session_student ON attendance (session, student)',
    ],
  })
  app.save(attendance)
}, (app) => {
  app.delete(app.findCollectionByNameOrId('attendance'))
  app.delete(app.findCollectionByNameOrId('sessions'))
})
