import assert from 'node:assert/strict'
import { spawnSync, spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import net from 'node:net'
import { test } from 'node:test'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pocketbase = process.env.POCKETBASE_BIN || resolve(projectRoot, 'pocketbase', process.platform === 'win32' ? 'pocketbase.exe' : 'pocketbase')

async function freePort() {
  return new Promise((resolvePort, reject) => {
    const server = net.createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close((error) => error ? reject(error) : resolvePort(port))
    })
  })
}

async function waitForServer(url, child, logs) {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (child.exitCode !== null) throw new Error(`PocketBase exited before becoming ready.\n${logs.join('')}`)
    try {
      const response = await fetch(`${url}/api/health`)
      if (response.ok) return
    } catch { /* The server is still starting. */ }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 250))
  }
  throw new Error(`PocketBase did not become ready.\n${logs.join('')}`)
}

test('server access rules protect account and attendance data', async () => {
  const tempData = await mkdtemp(join(tmpdir(), 'presenceqr-access-'))
  const port = await freePort()
  const baseUrl = `http://127.0.0.1:${port}`
  const superEmail = 'pb-test-admin@example.local'
  const superPassword = 'OnlyForThisTest123!'
  const superCreate = spawnSync(pocketbase, ['superuser', 'create', superEmail, superPassword, '--dir', tempData], { cwd: projectRoot, encoding: 'utf8' })
  assert.equal(superCreate.status, 0, superCreate.stderr || superCreate.stdout)

  const child = spawn(pocketbase, [
    'serve', '--dir', tempData, '--hooksDir', join(projectRoot, 'pb_hooks'),
    '--migrationsDir', join(projectRoot, 'pb_migrations'), '--http', `127.0.0.1:${port}`,
  ], { cwd: projectRoot, stdio: ['ignore', 'pipe', 'pipe'] })
  const logs = []
  child.stdout.on('data', (chunk) => logs.push(chunk.toString()))
  child.stderr.on('data', (chunk) => logs.push(chunk.toString()))

  async function request(path, { token, method = 'GET', body } = {}) {
    const headers = {}
    if (token) headers.Authorization = token
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    const response = await fetch(`${baseUrl}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
    const payload = await response.json().catch(() => ({}))
    return { response, payload }
  }

  async function login(collection, email, password) {
    const { response, payload } = await request(`/api/collections/${collection}/auth-with-password`, { method: 'POST', body: { identity: email, password } })
    assert.equal(response.ok, true, JSON.stringify(payload))
    return payload.token
  }

  async function createRecord(collection, body, token) {
    const { response, payload } = await request(`/api/collections/${collection}/records`, { method: 'POST', token, body })
    assert.equal(response.ok, true, JSON.stringify(payload))
    return payload
  }

  try {
    await waitForServer(baseUrl, child, logs)
    const superToken = await login('_superusers', superEmail, superPassword)
    const admin = await createRecord('users', { name: 'Test admin', email: 'admin@example.local', password: 'AdminPass12345', passwordConfirm: 'AdminPass12345', role: 'admin', active: true }, superToken)
    const teacher = await createRecord('users', { name: 'Test teacher', email: 'teacher@example.local', password: 'TeacherPass12345', passwordConfirm: 'TeacherPass12345', role: 'teacher', active: true }, superToken)
    const student = await createRecord('users', { name: 'Test student', email: 'student@example.local', password: 'StudentPass12345', passwordConfirm: 'StudentPass12345', role: 'student', active: true, groupName: 'GI2-G1' }, superToken)
    const classmate = await createRecord('users', { name: 'Classmate', email: 'classmate@example.local', password: 'ClassmatePass12345', passwordConfirm: 'ClassmatePass12345', role: 'student', active: true, groupName: 'GI2-G1' }, superToken)
    const otherTeacher = await createRecord('users', { name: 'Other teacher', email: 'other@example.local', password: 'OtherPass12345', passwordConfirm: 'OtherPass12345', role: 'teacher', active: true }, superToken)
    const group = await createRecord('groups', { code: 'GI2-G1', name: 'GI2-G1' }, superToken)
    const module = await createRecord('modules', { code: 'WEB201', name: 'Web', teachers: [teacher.id] }, superToken)
    const teacherToken = await login('users', 'teacher@example.local', 'TeacherPass12345')
    const studentToken = await login('users', 'student@example.local', 'StudentPass12345')
    const otherTeacherToken = await login('users', 'other@example.local', 'OtherPass12345')
    const adminToken = await login('users', 'admin@example.local', 'AdminPass12345')

    const csvImport = await request('/api/presenceqr/admin/import-users', {
      method: 'POST', token: adminToken,
      body: { csv: 'name,email,group,role\nCSV Teacher,csv-teacher@example.local,,teacher\n' },
    })
    assert.equal(csvImport.response.ok, true, JSON.stringify(csvImport.payload))
    assert.equal(csvImport.payload.created, 1, 'an admin can import a teacher from CSV')

    const { response: freeSignup } = await request('/api/collections/users/records', {
      method: 'POST', token: studentToken,
      body: { name: 'Unauthorized', email: 'unknown@example.local', password: 'UnknownPass12345', passwordConfirm: 'UnknownPass12345', role: 'student', active: true, groupName: 'GI2-G1' },
    })
    assert.equal(freeSignup.ok, false, 'students must not create accounts')

    const { response: roleEscalation } = await request(`/api/collections/users/records/${student.id}`, {
      method: 'PATCH', token: studentToken, body: { role: 'admin', groupName: 'OTHER', active: true },
    })
    assert.equal(roleEscalation.ok, false, 'students must not change their role or group')

    const sessionBody = {
      module: module.id, group: group.id, moduleName: module.name, groupName: group.name,
      teacher: teacher.id, status: 'open', shortCode: '481206',
      startsAt: new Date(Date.now() - 30 * 60_000).toISOString(), endsAt: new Date(Date.now() + 3_600_000).toISOString(),
      graceMinutes: 5, lateAfterMinutes: 10,
    }
    const session = await createRecord('sessions', sessionBody, teacherToken)
    const { response: unassignedSession } = await request('/api/collections/sessions/records', {
      method: 'POST', token: otherTeacherToken,
      body: { ...sessionBody, teacher: otherTeacher.id, shortCode: '481207' },
    })
    assert.equal(unassignedSession.ok, false, 'teachers must not create sessions for modules they do not teach')

    const { response: checkIn, payload: checkInPayload } = await request('/api/presenceqr/check-in', { method: 'POST', token: studentToken, body: { sessionId: session.id, shortCode: '481206' } })
    assert.equal(checkIn.ok, true, 'a student in the group can check in')
    assert.equal(checkInPayload.status, 'late', 'check-ins after the configured threshold are marked late')
    const { response: duplicate } = await request('/api/presenceqr/check-in', { method: 'POST', token: studentToken, body: { sessionId: session.id, shortCode: '481206' } })
    assert.equal(duplicate.ok, false, 'duplicate check-ins must be rejected')

    const otherAttendance = await request(`/api/collections/attendance/records?filter=student%3D%22${classmate.id}%22`, { token: studentToken })
    assert.equal(otherAttendance.response.ok, true)
    assert.equal(otherAttendance.payload.totalItems, 0, 'students must not list classmates attendance')

    const { response: roster } = await request(`/api/presenceqr/sessions/${session.id}/roster`, { token: otherTeacherToken })
    assert.equal(roster.status, 403, 'a teacher must not read another teacher roster')
    const { response: riskInputs } = await request(`/api/presenceqr/sessions/${session.id}/risk-inputs`, { token: otherTeacherToken })
    assert.equal(riskInputs.status, 403, 'a teacher must not read another teacher risk inputs')
    const ownerRiskInputs = await request(`/api/presenceqr/sessions/${session.id}/risk-inputs`, { token: teacherToken })
    assert.equal(ownerRiskInputs.response.ok, true)
    assert.equal(ownerRiskInputs.payload.students.length, 2, 'only the session owner receives the risk inputs for their group')

    const expiredSession = await createRecord('sessions', {
      ...sessionBody, shortCode: '481208', startsAt: new Date(Date.now() - 3_600_000).toISOString(),
      endsAt: new Date(Date.now() - 60_000).toISOString(), graceMinutes: 0, lateAfterMinutes: 10,
    }, teacherToken)
    const expiredCheckIn = await request('/api/presenceqr/check-in', { method: 'POST', token: studentToken, body: { sessionId: expiredSession.id, shortCode: '481208' } })
    assert.equal(expiredCheckIn.response.ok, false, 'check-in is rejected after the grace period')
    const closedSession = await request(`/api/collections/sessions/records/${expiredSession.id}`, { token: teacherToken })
    assert.equal(closedSession.payload.status, 'closed', 'an expired session is closed during check-in')

    const { response: passwordChange } = await request(`/api/collections/users/records/${student.id}`, {
      method: 'PATCH', token: studentToken,
      body: { oldPassword: 'StudentPass12345', password: 'ChangedPass12345', passwordConfirm: 'ChangedPass12345' },
    })
    assert.equal(passwordChange.ok, true, 'a student may change their password with the current password')
    assert.equal((await login('users', student.email, 'ChangedPass12345')).length > 0, true)
    assert.equal(admin.role, 'admin')
  } finally {
    child.kill()
    await new Promise((resolveClose) => child.once('exit', resolveClose))
    await rm(tempData, { recursive: true, force: true })
  }
})
