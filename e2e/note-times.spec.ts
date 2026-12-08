import { utimes } from 'node:fs/promises'
import { expect, test } from './fixtures'
import { editor, noteButton, openSettings, sidebar, typeInEditor } from './support/ui'

// Epic 17: note created/updated times in the sidebar row and the path bar.

const TWO_DAYS_MS = 2 * 86_400_000

/** The sidebar row (group div) that holds a note's button, time and actions. */
const row = (page: Parameters<typeof noteButton>[0], label: string) =>
  noteButton(page, label).locator('..')
const rowTime = (page: Parameters<typeof noteButton>[0], label: string) =>
  row(page, label).getByTestId('note-row-time')
const meta = (page: Parameters<typeof noteButton>[0]) => page.getByTestId('note-meta')

test.describe('sidebar row time', () => {
  test.use({
    vaultFiles: {
      'Fresh.md': '# Fresh\n',
      'Folder/Inner.md': 'inner\n',
    },
  })

  test('a note row shows a time, folders do not, and hover swaps it for the actions', async ({
    page,
  }) => {
    await expect(rowTime(page, 'Fresh')).toBeVisible()
    await expect(rowTime(page, 'Fresh')).toHaveText(/\d{1,2}[:.]\d{2}/)
    await expect(
      sidebar(page)
        .getByRole('button', { name: 'Folder', exact: true })
        .locator('..')
        .getByTestId('note-row-time'),
    ).toHaveCount(0)

    const rename = sidebar(page).getByRole('button', { name: 'Rename Fresh', exact: true })
    await expect(rename).toBeHidden()
    await noteButton(page, 'Fresh').hover()
    await expect(rowTime(page, 'Fresh')).toBeHidden()
    await expect(rename).toBeVisible()

    await page.mouse.move(600, 400)
    await expect(rowTime(page, 'Fresh')).toBeVisible()
    await expect(rename).toBeHidden()
  })

  test('the active row keeps the muted meta colour', async ({ page }) => {
    await noteButton(page, 'Fresh').click()
    await page.mouse.move(600, 400)
    const color = await rowTime(page, 'Fresh').evaluate((el) => getComputedStyle(el).color)
    // slate-400 (dark) — not the accent colour.
    expect(color).toBe(
      await page.evaluate(() => {
        const probe = document.createElement('span')
        probe.className = 'text-slate-400'
        document.body.append(probe)
        const c = getComputedStyle(probe).color
        probe.remove()
        return c
      }),
    )
  })
})

test.describe('path bar and updates', () => {
  test.use({
    vaultFiles: {
      'Dated.md': '---\ncreated: 2026-01-05T09:30\n---\n# Dated\n',
      'Plain.md': '# Plain\n',
    },
  })

  test('shows created and updated; created is exact with frontmatter', async ({ page }) => {
    await noteButton(page, 'Dated').click()
    await expect(meta(page)).toContainText('Created')
    await expect(meta(page)).toContainText('Updated')
    await expect(meta(page)).toContainText(/2026.*09:30/)
    await expect(page.getByTestId('note-created-approx')).toHaveCount(0)
  })

  test('a note without frontmatter shows an approximate (~) created time with a tooltip', async ({
    page,
  }) => {
    await noteButton(page, 'Plain').click()
    const approx = page.getByTestId('note-created-approx')
    await expect(approx).toBeVisible()
    await expect(approx).toHaveText(/^~/)
    await expect(approx).toHaveAttribute('title', /estimated from the file system/)
  })

  test('Updated changes after a save', async ({ slate }) => {
    const old = new Date(Date.now() - TWO_DAYS_MS)
    await utimes(slate.vault.abs('Plain.md'), old, old)
    await slate.restart()
    const page2 = slate.page

    await expect(rowTime(page2, 'Plain')).toHaveText(/2 days ago/)
    await noteButton(page2, 'Plain').click()
    const before = await meta(page2).innerText()

    await typeInEditor(page2, 'more text')
    await page2.keyboard.press('Control+s')

    await expect.poll(() => meta(page2).innerText()).not.toBe(before)
    await expect(rowTime(page2, 'Plain')).toHaveText(/\d{1,2}[:.]\d{2}/)
    await expect(editor(page2)).toContainText('more text')
  })
})

test.describe('Turkish format', () => {
  test.use({
    settings: { language: 'tr' },
    vaultFiles: { 'Dated.md': '---\ncreated: 2026-01-05T09:30\n---\n# Dated\n' },
  })

  test('the path bar uses dd.MM.yyyy HH:mm and Turkish labels', async ({ page }) => {
    await page.getByRole('button', { name: 'Dated', exact: true }).first().click()
    await expect(meta(page)).toContainText('Oluşturuldu 05.01.2026 09:30')
    await expect(meta(page)).toContainText('Güncellendi')
  })
})

test('the list-item timestamps setting toggles and persists across restart', async ({
  slate,
  page,
}) => {
  await openSettings(page)
  const toggle = sidebar(page).getByRole('switch', { name: 'Toggle list item timestamps' })
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', 'false')

  const page2 = await slate.restart()
  await openSettings(page2)
  await expect(
    sidebar(page2).getByRole('switch', { name: 'Toggle list item timestamps' }),
  ).toHaveAttribute('aria-checked', 'false')
})
