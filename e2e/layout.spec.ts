import {
  atLightestLoad,
  exerciseCard,
  expect,
  expectConfirm,
  expectFitsScreen,
  finishWalkthrough,
  historyRows,
  logASession,
  logSets,
  pickEffort,
  restore,
  setBenchToWaves,
  setUpFromTemplate,
  tab,
  test,
  wavesBackup,
} from './support'

// Every screen and state at phone widths: no sideways scrolling, no clipped button labels
// (TESTING.md). The projects in playwright.config.ts run these at 375px and 320px. Each check names
// something only that screen shows, so it measures the screen it says it does.

test('first run: each tab with no program', async ({ page }) => {
  await expectFitsScreen(page, 'Today, empty', page.getByText('No program yet'))
  await tab(page, 'History').click()
  await expectFitsScreen(page, 'History, empty', page.getByText('No exercises yet'))
  await tab(page, 'Program').click()
  await expectFitsScreen(page, 'Program, empty', page.getByRole('button', { name: 'Use 4-day Upper/Lower' }))
})

test('every step of the starting-numbers walkthrough, and Today once it is done', async ({ page }) => {
  await setUpFromTemplate(page, (exercise) => expectFitsScreen(page, 'walkthrough step', exercise))
  await expectFitsScreen(page, 'Today, ready to start', page.getByRole('button', { name: 'Start Upper A' }))
})

test('the Main Lift + Volume template: its walkthrough and Today, with the same lift twice on a day', async ({
  page,
}) => {
  await tab(page, 'Program').click()
  await page.getByRole('button', { name: 'Use 4-day Main Lift + Volume (5/3/1-style)' }).click()
  // Leave only the Squat day's three, so the list names the lift's two entries.
  for (let step = 1; step <= 9; step++) {
    await expect(page.getByText(`Starting numbers · ${step} of 12`)).toBeVisible()
    await expectFitsScreen(page, 'walkthrough step', page.getByRole('heading', { level: 2 }))
    await page.getByRole('button', { name: 'Next' }).click()
  }
  await expect(page.getByText('Starting numbers · 10 of 12')).toBeVisible()
  await page.getByRole('button', { name: 'Finish later' }).click()
  await expectFitsScreen(
    page,
    'starting numbers needed, with the same lift twice on a day',
    page.getByText(/^Back Squat \(Waves\), Back Squat \(Accessory\), Lying Leg Curl need/),
  )
  await page.getByRole('button', { name: 'Enter starting numbers' }).click()
  await finishWalkthrough(page, (exercise) => expectFitsScreen(page, 'walkthrough step', exercise))
  await expectFitsScreen(page, 'Today, ready to start', page.getByRole('button', { name: 'Start Press' }))
  await page.getByRole('button', { name: 'Start Press' }).click()
  await expectFitsScreen(
    page,
    'live session with a main lift and its volume',
    page.getByRole('button', { name: 'Finish session' }),
  )

  // Both cards share a heading, so a set is logged on each by position.
  const entries = exerciseCard(page, 'Overhead Press')
  for (const card of [entries.nth(0), entries.nth(1)]) {
    await card.getByRole('button', { name: 'Log set' }).click()
    await expect(card.locator('.set-list li')).toHaveCount(1)
  }
  await page.getByRole('button', { name: 'Finish session' }).click()
  await expectConfirm(page, /^Only 2 of \d+ sets logged\. Finish anyway\?/)
  await tab(page, 'History').click()
  await expect(page.getByText('Press · Accessory')).toBeVisible()
  await expectFitsScreen(
    page,
    "History, with the lift's two entries tagged",
    page.getByText('Press · Waves'),
  )
})

test('Today: starting numbers still needed, and a day out of rotation', async ({ page }) => {
  await tab(page, 'Program').click()
  await page.getByRole('button', { name: 'Use 4-day Upper/Lower' }).click()
  await page.getByRole('button', { name: 'Finish later' }).click()
  await expectFitsScreen(
    page,
    'starting numbers needed',
    page.getByRole('heading', { name: 'Starting numbers needed' }),
  )

  await page.getByRole('button', { name: 'Enter starting numbers' }).click()
  await finishWalkthrough(page)
  await page.getByRole('combobox').selectOption({ label: 'Lower A' })
  await expectConfirm(page, /^Lower A isn't next in the rotation/)
  await expectFitsScreen(page, 'a day out of rotation', page.getByRole('button', { name: 'Start Lower A' }))
})

test('Today: a fail at the lightest load, with Edit exercise', async ({ page }) => {
  await restore(page, atLightestLoad)
  await tab(page, 'Today').click()
  await expectFitsScreen(
    page,
    'a fail at the lightest load',
    page.getByRole('button', { name: 'Edit exercise' }),
  )
})

test('a live session on Reps left, and the exercise menu', async ({ page }) => {
  await setUpFromTemplate(page)
  await page.getByRole('button', { name: 'Start Upper A' }).click()
  await expectFitsScreen(
    page,
    'live session (Reps left)',
    page.getByRole('button', { name: 'Finish session' }),
  )
  await page.getByRole('button', { name: 'Options for Bench Press' }).click()
  await expectFitsScreen(page, 'exercise menu', page.getByRole('button', { name: 'Replace…' }))
})

test('a live session on RPE: set states, extra sets, replace and skip', async ({ page }) => {
  await restore(page)
  await tab(page, 'Today').click()
  await expectFitsScreen(page, 'Today with a note from last time', page.getByText(/^Last time:/))
  await page.getByRole('button', { name: 'Start Upper A' }).click()
  await expectFitsScreen(page, 'live session (RPE)', page.getByRole('group', { name: /\(required\)$/ }))

  await pickEffort(page)
  await logSets(page, 'Bench Press', 3)
  const bench = exerciseCard(page, 'Bench Press')
  await expectFitsScreen(page, 'all sets logged', bench.getByRole('button', { name: '+ Add set' }))

  await bench.locator('.set-row').first().click()
  await expectFitsScreen(page, 'editing a logged set', bench.getByRole('button', { name: 'Delete set' }))
  await bench.getByRole('button', { name: 'Cancel' }).click()

  await bench.getByRole('button', { name: '+ Add set' }).click()
  await expectFitsScreen(page, 'extra set form', bench.getByRole('button', { name: 'Cancel' }))
  await bench.getByRole('button', { name: 'Cancel' }).click()

  const raise = exerciseCard(page, 'Cable Lateral Raise')
  await page.getByRole('button', { name: 'Options for Cable Lateral Raise' }).click()
  await raise.getByRole('button', { name: 'Replace…' }).click()
  await expectFitsScreen(page, 'replace form', raise.getByPlaceholder('e.g. Machine chest press'))
  await raise
    .getByPlaceholder('e.g. Machine chest press')
    .fill('Dumbbell Lateral Raise, seated, slow negatives')
  await raise.getByRole('button', { name: 'Replace', exact: true }).click()
  await expectFitsScreen(page, 'a replaced exercise', raise.getByText('Dumbbell Lateral Raise, seated'))

  await page.getByRole('button', { name: 'Options for Cable Lateral Raise' }).click()
  await raise.getByRole('button', { name: 'Undo replace' }).click()
  await page.getByRole('button', { name: 'Options for Cable Lateral Raise' }).click()
  await raise.getByRole('button', { name: 'Skip today' }).click()
  await expectFitsScreen(page, 'a skipped exercise', raise.getByRole('heading', { name: /skipped today$/ }))
})

test('a live session on Perceived effort', async ({ page }) => {
  await restore(page)
  await page.getByRole('button', { name: 'Perceived effort' }).click()
  await tab(page, 'Today').click()
  await page.getByRole('button', { name: 'Start Upper A' }).click()
  await expectFitsScreen(page, 'live session (Perceived)', page.getByRole('group', { name: /\(required\)$/ }))
})

test('History, and a finished session opened for editing', async ({ page }) => {
  await setUpFromTemplate(page)
  await logASession(page)
  await tab(page, 'History').click()
  await expectFitsScreen(page, 'History after one session', historyRows(page))

  await restore(page)
  await tab(page, 'History').click()
  await expectFitsScreen(
    page,
    'History with a chart, substitute, extra set and note',
    page.locator('figure.chart'),
  )
  await historyRows(page).first().click()
  await expectFitsScreen(page, 'finished session, editing', page.getByRole('button', { name: 'Done' }))
})

test('Program: days, the exercise form and picker, and after changing programs', async ({ page }) => {
  await setUpFromTemplate(page)
  await tab(page, 'Program').click()
  const bench = page.getByRole('button', { name: /^Bench Press/ })
  await expectFitsScreen(page, 'Program with a template', bench)

  await bench.click()
  await expectFitsScreen(page, 'exercise form, editing', page.getByRole('heading', { name: /Bench Press/ }))
  await tab(page, 'Program').click()

  await page.getByRole('button', { name: '+ Add exercise' }).first().click()
  await expectFitsScreen(page, 'exercise picker', page.getByRole('button', { name: 'Custom exercise…' }))
  await page.getByRole('searchbox', { name: 'Search' }).fill('curl')
  await expectFitsScreen(page, 'exercise picker, searching', page.locator('.bank-item').first())
  await page.locator('.bank-item').first().click()
  await expectFitsScreen(page, 'exercise form, from the bank', page.getByRole('button', { name: 'Cancel' }))
  await tab(page, 'Program').click()

  await page.getByRole('button', { name: '+ Add exercise' }).first().click()
  await page.getByRole('button', { name: 'Custom exercise…' }).click()
  await expectFitsScreen(page, 'exercise form, custom', page.getByRole('button', { name: 'Cancel' }))
  await tab(page, 'Program').click()

  await page.getByRole('button', { name: 'Change your program…' }).click()
  await expectConfirm(page, /^Change your program\?/)
  await expectFitsScreen(
    page,
    'Program after changing programs',
    page.getByRole('button', { name: 'Use 4-day Upper/Lower' }),
  )
})

test('Program: the exercise form with Linear picked, and with its scheme fixed', async ({ page }) => {
  await setUpFromTemplate(page)
  await tab(page, 'Program').click()
  await page.getByRole('button', { name: /^Bench Press/ }).click()
  await page.getByRole('button', { name: 'Linear', exact: true }).click()
  await expectFitsScreen(page, 'exercise form, Linear', page.getByLabel('Increase each session (lb)'))
  await page.getByRole('button', { name: 'Save exercise' }).click()
  await expectFitsScreen(page, 'Program with a Linear exercise', page.getByText(/· Linear \+5 lb ·/))

  await restore(page)
  await tab(page, 'Program').click()
  await page.getByRole('button', { name: /^Bench Press/ }).click()
  await expectFitsScreen(page, 'exercise form, scheme fixed', page.getByText(/^Fixed once it's been logged/))
})

test('Program: the exercise form with Waves picked', async ({ page }) => {
  await setUpFromTemplate(page)
  await tab(page, 'Program').click()
  await page.getByRole('button', { name: /^Bench Press/ }).click()
  await page.getByRole('button', { name: 'Waves', exact: true }).click()
  await expectFitsScreen(
    page,
    'exercise form, Waves',
    page.getByLabel('Training max increase each cycle (lb)'),
  )
  await page.getByRole('button', { name: 'Save exercise' }).click()
  await expectFitsScreen(page, 'Program with a Waves exercise', page.getByText(/· Waves \+5 lb · Barbell/))
})

test('a Waves exercise: its suggestion on Today and its sets in a live session', async ({ page }) => {
  await setUpFromTemplate(page)
  await setBenchToWaves(page)
  await tab(page, 'Today').click()
  await expectFitsScreen(page, 'Today, a Waves suggestion', page.getByText('Week 1 of 4'))

  await page.getByRole('button', { name: 'Start Upper A' }).click()
  const bench = exerciseCard(page, 'Bench Press')
  await logSets(page, 'Bench Press', 2)
  await expectFitsScreen(
    page,
    'Waves, the AMRAP set with effort',
    bench.getByRole('heading', { name: /^Set 3 · AMRAP, 5\+ reps$/ }),
  )
  await expect(bench.getByRole('group', { name: /\(optional\)$/ })).toBeVisible()
  await bench.getByRole('button', { name: 'Log set' }).click()
  await expect(bench.locator('.set-list li')).toHaveCount(3)
  await expectFitsScreen(page, 'Waves, all sets logged', bench.getByRole('button', { name: '+ Add set' }))

  await bench.locator('.set-row').nth(2).click()
  await expectFitsScreen(page, 'Waves, editing the AMRAP set', bench.getByRole('heading', { name: /AMRAP/ }))
})

test('Today: a Waves exercise in its deload week 4', async ({ page }) => {
  await restore(page, wavesBackup())
  await tab(page, 'Today').click()
  await expectFitsScreen(page, 'Today, Waves week 4', page.getByText('Week 4 of 4 · Deload'))
  await page.getByRole('button', { name: 'Start Upper A' }).click()
  await expectFitsScreen(
    page,
    'a Waves deload session',
    exerciseCard(page, 'Bench Press').locator('.tag', { hasText: 'Deload' }),
  )
})

test('every step of the 3-day Novice A/B walkthrough', async ({ page }) => {
  await tab(page, 'Program').click()
  await page.getByRole('button', { name: 'Use 3-day Novice A/B' }).click()
  await finishWalkthrough(page, (exercise) => expectFitsScreen(page, 'Novice walkthrough step', exercise))
  await expectFitsScreen(page, 'Today, Workout A', page.getByRole('button', { name: 'Start Workout A' }))
})
