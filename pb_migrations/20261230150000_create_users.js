migrate((app) => {
  const collection = app.findCollectionByNameOrId('users')
  collection.listRule = '@request.auth.role = "admin" || id = @request.auth.id'
  collection.viewRule = '@request.auth.role = "admin" || id = @request.auth.id'
  collection.createRule = '@request.auth.role = "admin"'
  collection.updateRule = '@request.auth.role = "admin"'
  collection.deleteRule = '@request.auth.role = "admin"'
  collection.manageRule = '@request.auth.role = "admin"'
  collection.authRule = 'active = true'
  collection.fields.add(
    new TextField({ name: 'name', required: true, max: 120 }),
    new SelectField({ name: 'role', required: true, maxSelect: 1, values: ['student', 'teacher', 'admin'] }),
    new BoolField({ name: 'active' }),
    new TextField({ name: 'groupName', max: 80 })
  )
  collection.addIndex('idx_users_role_active', false, 'role, active', '')
  app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId('users')
  collection.listRule = null
  collection.viewRule = null
  collection.createRule = null
  collection.updateRule = null
  collection.deleteRule = null
  collection.manageRule = null
  collection.authRule = null
  collection.fields.removeByName('name')
  collection.fields.removeByName('role')
  collection.fields.removeByName('active')
  collection.fields.removeByName('groupName')
  collection.removeIndex('idx_users_role_active')
  app.save(collection)
})
