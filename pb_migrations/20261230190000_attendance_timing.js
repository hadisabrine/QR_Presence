migrate((app) => {
  const sessions = app.findCollectionByNameOrId('sessions')
  sessions.fields.add(
    new NumberField({ name: 'graceMinutes', min: 0, max: 60 }),
    new NumberField({ name: 'lateAfterMinutes', min: 0, max: 180 })
  )
  app.save(sessions)

  const attendance = app.findCollectionByNameOrId('attendance')
  attendance.fields.add(new SelectField({ name: 'status', required: false, maxSelect: 1, values: ['present', 'late'] }))
  app.save(attendance)
}, (app) => {
  const attendance = app.findCollectionByNameOrId('attendance')
  attendance.fields.removeByName('status')
  app.save(attendance)

  const sessions = app.findCollectionByNameOrId('sessions')
  sessions.fields.removeByName('graceMinutes')
  sessions.fields.removeByName('lateAfterMinutes')
  app.save(sessions)
})
