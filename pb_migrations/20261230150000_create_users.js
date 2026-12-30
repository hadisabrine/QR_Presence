migrate((app) => {
  const collection = new Collection({
    type: 'auth',
    name: 'users',
    listRule: '@request.auth.role = "admin" || id = @request.auth.id',
    viewRule: '@request.auth.role = "admin" || id = @request.auth.id',
    createRule: '@request.auth.role = "admin"',
    updateRule: '@request.auth.role = "admin"',
    deleteRule: '@request.auth.role = "admin"',
    manageRule: '@request.auth.role = "admin"',
    authRule: 'active = true',
    fields: [
      { type: 'text', name: 'name', required: true, max: 120 },
      { type: 'select', name: 'role', required: true, maxSelect: 1, values: ['student', 'teacher', 'admin'] },
      { type: 'bool', name: 'active' },
      { type: 'text', name: 'groupName', max: 80 },
    ],
    passwordAuth: { enabled: true, identityFields: ['email'] },
    indexes: [
      'CREATE INDEX idx_users_role_active ON users (role, active)',
    ],
  })

  app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId('users')
  app.delete(collection)
})
