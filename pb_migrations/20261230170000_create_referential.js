migrate((app) => {
  const users = app.findCollectionByNameOrId('users')
  const groups = new Collection({
    type: 'base',
    name: 'groups',
    listRule: '@request.auth.role = "admin" || @request.auth.role = "teacher"',
    viewRule: '@request.auth.role = "admin" || @request.auth.role = "teacher"',
    createRule: '@request.auth.role = "admin"',
    updateRule: '@request.auth.role = "admin"',
    deleteRule: '@request.auth.role = "admin"',
    fields: [
      { type: 'text', name: 'name', required: true, max: 80 },
      { type: 'text', name: 'code', required: true, max: 24 },
    ],
    indexes: ['CREATE UNIQUE INDEX idx_groups_code ON groups (code)'],
  })
  app.save(groups)

  const modules = new Collection({
    type: 'base',
    name: 'modules',
    listRule: '@request.auth.role = "admin" || teachers.id ?= @request.auth.id',
    viewRule: '@request.auth.role = "admin" || teachers.id ?= @request.auth.id',
    createRule: '@request.auth.role = "admin"',
    updateRule: '@request.auth.role = "admin"',
    deleteRule: '@request.auth.role = "admin"',
    fields: [
      { type: 'text', name: 'name', required: true, max: 120 },
      { type: 'text', name: 'code', required: true, max: 24 },
      { type: 'relation', name: 'teachers', required: true, collectionId: users.id, cascadeDelete: false, maxSelect: 100 },
    ],
    indexes: ['CREATE UNIQUE INDEX idx_modules_code ON modules (code)'],
  })
  app.save(modules)

  const sessions = app.findCollectionByNameOrId('sessions')
  sessions.fields.add(new RelationField({
    name: 'module', required: true, collectionId: modules.id, cascadeDelete: false, maxSelect: 1,
  }))
  sessions.fields.add(new RelationField({
    name: 'group', required: true, collectionId: groups.id, cascadeDelete: false, maxSelect: 1,
  }))
  sessions.createRule = '@request.auth.role = "teacher" && teacher = @request.auth.id && module.teachers.id ?= @request.auth.id && group.name = groupName'
  sessions.updateRule = 'teacher = @request.auth.id && module.teachers.id ?= @request.auth.id && group.name = groupName'
  app.save(sessions)
}, (app) => {
  const sessions = app.findCollectionByNameOrId('sessions')
  sessions.fields.removeByName('module')
  sessions.fields.removeByName('group')
  sessions.createRule = '@request.auth.role = "teacher" && @request.body.teacher = @request.auth.id'
  sessions.updateRule = 'teacher = @request.auth.id'
  app.save(sessions)
  app.delete(app.findCollectionByNameOrId('modules'))
  app.delete(app.findCollectionByNameOrId('groups'))
})
