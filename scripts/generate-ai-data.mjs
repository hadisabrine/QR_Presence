import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const baseSeed = 20261230
const rowsPerGenerator = 1200

function random(seed) {
  let state = seed >>> 0
  return () => {
    state = (1664525 * state + 1013904223) >>> 0
    return state / 4294967296
  }
}

function sigmoid(value) {
  return 1 / (1 + Math.exp(-value))
}

function makeData(generator, count, seed) {
  const rand = random(seed)
  const rows = []
  for (let i = 0; i < count; i++) {
    const historyLength = 8
    const hiddenRisk = rand()
    const history = []
    for (let j = 0; j < historyLength; j++) {
      const attendanceProbability = generator === 'A'
        ? Math.max(0.18, Math.min(0.98, 0.91 - hiddenRisk * 0.38 + (rand() - 0.5) * 0.2))
        : Math.max(0.18, Math.min(0.98, 0.96 - hiddenRisk * 0.55 + (rand() - 0.5) * 0.24))
      history.push(rand() < attendanceProbability ? 1 : 0)
    }
    const recentPresenceRate = history.reduce((sum, value) => sum + value, 0) / historyLength
    let absenceStreak = 0
    for (let j = history.length - 1; j >= 0 && history[j] === 0; j--) absenceStreak++
    const slot = Math.floor(rand() * 4)
    const slotEarly = slot === 0 ? 1 : 0
    const slotLate = slot === 3 ? 1 : 0
    const noise = (rand() - 0.5) * (generator === 'A' ? 0.8 : 1.5)
    const logit = generator === 'A'
      ? -1.45 + 2.15 * (1 - recentPresenceRate) + 0.32 * absenceStreak + 0.55 * slotLate + noise
      : -1.65 + 0.65 * (1 - recentPresenceRate) + 0.78 * absenceStreak + 1.1 * slotEarly + noise
    const absentNext = rand() < sigmoid(logit) ? 1 : 0
    rows.push({
      id: `synthetic-${generator}-${String(i + 1).padStart(4, '0')}`,
      recentPresenceRate,
      absenceStreak,
      slotEarly,
      slotLate,
      absentNext,
    })
  }
  return rows
}

function toCsv(rows) {
  const header = 'id,recentPresenceRate,absenceStreak,slotEarly,slotLate,absentNext'
  return `${header}\n${rows.map((row) => [row.id, row.recentPresenceRate.toFixed(4), row.absenceStreak, row.slotEarly, row.slotLate, row.absentNext].join(',')).join('\n')}\n`
}

await mkdir(resolve(root, 'ai/data'), { recursive: true })
await writeFile(resolve(root, 'ai/data/generator-a.csv'), toCsv(makeData('A', rowsPerGenerator, baseSeed)), 'utf8')
await writeFile(resolve(root, 'ai/data/generator-b.csv'), toCsv(makeData('B', rowsPerGenerator, baseSeed + 1)), 'utf8')
console.log(`Generated ${rowsPerGenerator} rows per synthetic generator (seeds ${baseSeed} and ${baseSeed + 1}).`)
