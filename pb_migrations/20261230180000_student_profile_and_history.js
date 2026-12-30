migrate((app) => {
  const users = app.findCollectionByNameOrId('users')
  users.updateRule = '@request.auth.role = "admin" || (id = @request.auth.id && @request.body.name:changed = false && @request.body.email:changed = false && @request.body.role:changed = false && @request.body.groupName:changed = false && @request.body.active:changed = false)'
  app.save(users)

  const sessions = app.findCollectionByNameOrId('sessions')
  sessions.viewRule = 'teacher = @request.auth.id || (@request.auth.role = "student" && status = "open" && groupName = @request.auth.groupName) || (@request.auth.role = "student" && @collection.attendance:mine.session ?= id && @collection.attendance:mine.student ?= @request.auth.id)'
  app.save(sessions)
}, (app) => {
  const users = app.findCollectionByNameOrId('users')
  users.updateRule = '@request.auth.role = "admin"'
  app.save(users)

  const sessions = app.findCollectionByNameOrId('sessions')
  sessions.viewRule = 'teacher = @request.auth.id || (@request.auth.role = "student" && status = "open" && groupName = @request.auth.groupName)'
  app.save(sessions)
})
