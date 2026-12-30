import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const featureNames = ['recentPresenceRate', 'absenceStreak', 'slotEarly', 'slotLate']
const trainingSeed = 20261231
const generatorSeedA = 20261230
const generatorSeedB = 20261231
const settings = { epochs: 700, learningRate: 0.08, batch: 'full', thresholdCandidates: 0.05 }

function parseCsv(text) {
  const [header, ...lines] = text.trim().split(/\r?\n/)
  const names = header.split(',')
  return lines.filter(Boolean).map((line) => {
    const values = line.split(',')
    const row = Object.fromEntries(names.map((name, index) => [name, values[index]]))
    for (const name of featureNames) row[name] = Number(row[name])
    row.absentNext = Number(row.absentNext)
    return row
  })
}

function random(seed) {
  let state = seed >>> 0
  return () => {
    state = (1664525 * state + 1013904223) >>> 0
    return state / 4294967296
  }
}

function shuffle(items, seed) {
  const result = [...items]
  const rand = random(seed)
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

function splitRows(rows, seed) {
  const shuffled = shuffle(rows, seed)
  const trainEnd = Math.floor(shuffled.length * 0.7)
  const validationEnd = Math.floor(shuffled.length * 0.85)
  return { train: shuffled.slice(0, trainEnd), validation: shuffled.slice(trainEnd, validationEnd), test: shuffled.slice(validationEnd) }
}

function standardize(train, rows) {
  const mean = featureNames.map((key) => train.reduce((sum, row) => sum + row[key], 0) / train.length)
  const scale = featureNames.map((key, index) => Math.sqrt(train.reduce((sum, row) => sum + (row[key] - mean[index]) ** 2, 0) / train.length) || 1)
  const x = (row) => featureNames.map((key, index) => (row[key] - mean[index]) / scale[index])
  return { mean, scale, x: rows.map(x), transform: x }
}

function sigmoid(value) {
  if (value < -30) return 0
  if (value > 30) return 1
  return 1 / (1 + Math.exp(-value))
}

function fit(rows, l2, seed) {
  const prep = standardize(rows, rows)
  const vectors = prep.x
  const labels = rows.map((row) => row.absentNext)
  const weights = Array(featureNames.length + 1).fill(0)
  const rand = random(seed)
  weights[0] = (rand() - 0.5) * 0.01
  for (let epoch = 0; epoch < settings.epochs; epoch++) {
    const gradient = Array(weights.length).fill(0)
    for (let i = 0; i < vectors.length; i++) {
      let z = weights[0]
      for (let j = 0; j < vectors[i].length; j++) z += weights[j + 1] * vectors[i][j]
      const error = sigmoid(z) - labels[i]
      gradient[0] += error
      for (let j = 0; j < vectors[i].length; j++) gradient[j + 1] += error * vectors[i][j]
    }
    for (let j = 0; j < weights.length; j++) {
      const penalty = j === 0 ? 0 : l2 * weights[j]
      weights[j] -= settings.learningRate * (gradient[j] / rows.length + penalty)
    }
  }
  return { weights, mean: prep.mean, scale: prep.scale, l2 }
}

function probability(model, row) {
  let z = model.weights[0]
  featureNames.forEach((key, index) => { z += model.weights[index + 1] * ((row[key] - model.mean[index]) / model.scale[index]) })
  return sigmoid(z)
}

function confusion(rows, predictor, threshold) {
  const result = { tp: 0, fp: 0, tn: 0, fn: 0 }
  for (const row of rows) {
    const predicted = predictor(row) >= threshold ? 1 : 0
    if (predicted && row.absentNext) result.tp++
    else if (predicted) result.fp++
    else if (row.absentNext) result.fn++
    else result.tn++
  }
  const precision = result.tp / (result.tp + result.fp) || 0
  const recall = result.tp / (result.tp + result.fn) || 0
  const specificity = result.tn / (result.tn + result.fp) || 0
  const accuracy = (result.tp + result.tn) / rows.length
  const f1 = precision + recall ? 2 * precision * recall / (precision + recall) : 0
  return { ...result, accuracy, precision, recall, specificity, f1 }
}

function chooseThreshold(rows, model) {
  let best = { threshold: 0.5, f1: -1 }
  for (let threshold = 0.1; threshold <= 0.80001; threshold += settings.thresholdCandidates) {
    const score = confusion(rows, (row) => probability(model, row), threshold).f1
    if (score > best.f1) best = { threshold: Number(threshold.toFixed(2)), f1: score }
  }
  return best.threshold
}

function majorityMetrics(train, test) {
  const positives = train.reduce((sum, row) => sum + row.absentNext, 0)
  const majority = positives >= train.length / 2 ? 1 : 0
  return confusion(test, () => majority, 0.5)
}

function pct(value) { return `${(value * 100).toFixed(1)} %` }
function metricLine(name, m) { return `| ${name} | ${pct(m.accuracy)} | ${pct(m.precision)} | ${pct(m.recall)} | ${pct(m.f1)} | ${m.tp}/${m.fp}/${m.tn}/${m.fn} |` }

const dataA = parseCsv(await readFile(resolve(root, 'ai/data/generator-a.csv'), 'utf8'))
const dataB = parseCsv(await readFile(resolve(root, 'ai/data/generator-b.csv'), 'utf8'))
const parts = splitRows(dataA, trainingSeed)
const absenceRates = {
  generatorA: dataA.reduce((sum, row) => sum + row.absentNext, 0) / dataA.length,
  generatorB: dataB.reduce((sum, row) => sum + row.absentNext, 0) / dataB.length,
}
const fitted = [fit(parts.train, 0, trainingSeed), fit(parts.train, 0.1, trainingSeed)]
const scoredSettings = fitted.map((model) => {
  const threshold = chooseThreshold(parts.validation, model)
  return { model, threshold, validation: confusion(parts.validation, (row) => probability(model, row), threshold) }
})
scoredSettings.sort((a, b) => b.validation.f1 - a.validation.f1)
const chosen = scoredSettings[0]
const testA = confusion(parts.test, (row) => probability(chosen.model, row), chosen.threshold)
const testB = confusion(dataB, (row) => probability(chosen.model, row), chosen.threshold)
const baseline = majorityMetrics(parts.train, parts.test)
const errors = parts.test.map((row) => ({ ...row, score: probability(chosen.model, row) }))
  .filter((row) => (row.score >= chosen.threshold ? 1 : 0) !== row.absentNext)
  .slice(0, 5)

const variance = []
for (let seed = trainingSeed; seed < trainingSeed + 5; seed++) {
  const sample = splitRows(dataA, seed)
  const model = fit(sample.train, chosen.model.l2, seed)
  const threshold = chooseThreshold(sample.validation, model)
  variance.push(confusion(sample.test, (row) => probability(model, row), threshold))
}
const meanF1 = variance.reduce((sum, item) => sum + item.f1, 0) / variance.length
const stdF1 = Math.sqrt(variance.reduce((sum, item) => sum + (item.f1 - meanF1) ** 2, 0) / variance.length)

const outputModel = {
  name: 'PrésenceQR absence risk demo', version: 1, seed: trainingSeed,
  features: featureNames, mean: chosen.model.mean, scale: chosen.model.scale,
  weights: chosen.model.weights, threshold: chosen.threshold,
  description: 'Suggestion locale issue de données synthétiques. Ne pas utiliser pour sanctionner ou prendre une décision automatique.',
}
await mkdir(resolve(root, 'public'), { recursive: true })
await mkdir(resolve(root, 'ai/reports'), { recursive: true })
await writeFile(resolve(root, 'public/risk-model.json'), `${JSON.stringify(outputModel, null, 2)}\n`)
await writeFile(resolve(root, 'ai/reports/evaluation.json'), `${JSON.stringify({ trainingSeed, generatorSeeds: { A: generatorSeedA, B: generatorSeedB }, settings, absenceRates, splitCounts: { train: parts.train.length, validation: parts.validation.length, test: parts.test.length }, settingsOnValidation: scoredSettings.map((item) => ({ l2: item.model.l2, threshold: item.threshold, metrics: item.validation })), chosenL2: chosen.model.l2, threshold: chosen.threshold, testA, testB, baseline, variance: { seeds: variance.length, meanF1, stdF1 }, errors }, null, 2)}\n`)

const report = `# Fiche du modèle d’alerte d’assiduité

## Objectif et précautions

Le modèle estime la probabilité d’absence à la séance suivante à partir de données d’historique. Il ne prend aucune décision et ne déclenche aucune sanction. Une alerte ne signifie pas qu’un étudiant sera absent; l’enseignant décide seul s’il souhaite proposer un échange. L’entraînement et l’inférence s’exécutent localement, sans API externe.

## Données

Deux générateurs déterministes produisent chacun ${rowsPerGeneratorText(dataA.length)} observations synthétiques. A utilise un effet marqué du taux de présence récent et un effet secondaire du créneau tardif. B utilise d’autres coefficients, un effet fort des absences consécutives et du créneau matinal, ainsi que davantage de bruit. Ce sont des hypothèses inventées, pas des observations de promotions réelles. Les descripteurs sont : taux de présence sur les huit dernières séances, nombre d’absences consécutives (0–8), et deux indicateurs de créneau (matin/soir; midi/après-midi servent de référence).

Les deux CSV sont generes avec les graines ${generatorSeedA} et ${generatorSeedB}. Le jeu A est melange avec la graine de separation ${trainingSeed}, puis separe en ${parts.train.length}/${parts.validation.length}/${parts.test.length} observations (apprentissage/validation/test, 70/15/15). Le test A est evalue uniquement apres le choix du modele et du seuil sur validation. Le jeu B mesure le changement d hypotheses.

Taux d absence genere : A ${(absenceRates.generatorA * 100).toFixed(1)} %, B ${(absenceRates.generatorB * 100).toFixed(1)} %.

## Comparaison des reglages sur validation

| Reglage | Exactitude | Precision | Rappel | F1 | TP/FP/TN/FN |
|---|---:|---:|---:|---:|---:|
${scoredSettings.map((item) => metricLine('L2 ' + item.model.l2, item.validation)).join('\n')}

## Resultats sur les tests

| Modèle | Exactitude | Précision | Rappel | F1 | TP/FP/TN/FN |
|---|---:|---:|---:|---:|---:|
${metricLine('Régression logistique, L2 ' + chosen.model.l2, testA)}
${metricLine('Référence majoritaire', baseline)}
${metricLine('Logistique sur générateur B', testB)}

Seuil choisi : ${chosen.threshold.toFixed(2)}. La matrice de confusion est écrite dans ai/reports/evaluation.json. Sur cinq découpages, F1 moyen = ${meanF1.toFixed(3)}; écart-type = ${stdF1.toFixed(3)}. Deux réglages de régularisation ont été comparés sur le même jeu de validation; leurs metriques de validation sont dans le rapport JSON.

## Cinq erreurs du modèle sur A

${errors.map((row) => `- ${row.id}: score ${(row.score * 100).toFixed(1)} %, résultat réel ${row.absentNext ? 'absence' : 'présence'}, présence récente ${row.recentPresenceRate.toFixed(2)}, absences consécutives ${row.absenceStreak}, créneau ${row.slotEarly ? 'matin' : row.slotLate ? 'soir' : 'intermédiaire'}.`).join('\n') || '- Aucun faux classement dans cet échantillon; cela ne prouve pas une fiabilité réelle.'}

## Limites et usage déconseillé

Les données sont synthétiques et la cible suit précisément des règles que le générateur a fabriquées. Une bonne mesure sur A indique surtout que le modèle retrouve ces règles; la baisse ou le déplacement des scores sur B montre la sensibilité aux hypothèses. Cela ne permet pas d’affirmer que le modèle prédit l’assiduité de vrais étudiants. Les facteurs sociaux, transport, santé, emploi et changements de groupe ne sont pas représentés. N’utilise pas ce score pour noter, punir, refuser une inscription ou cibler automatiquement un étudiant. Le score doit rester une suggestion confidentielle visible aux enseignants autorisés, recalculée à la demande et jamais stockée avec les données réelles.

## Reproductibilité

Les commandes npm ai:generate et ai:train produisent les deux CSV avec les graines ${generatorSeedA} et ${generatorSeedB}, entraînent la régression logistique pleine-batch (700 époques, taux 0,08), comparent L2 0 et 0,1, choisissent au F1 de validation, mesurent cinq découpages et écrivent le modèle local public/risk-model.json. Le modèle est inférieur à 1 Mio.
`
function rowsPerGeneratorText(value) { return `${value}` }
await writeFile(resolve(root, 'ai/reports/model-card.md'), report, 'utf8')
console.log(`Selected L2=${chosen.model.l2}, threshold=${chosen.threshold}; A test F1=${testA.f1.toFixed(3)}, B F1=${testB.f1.toFixed(3)}.`)
