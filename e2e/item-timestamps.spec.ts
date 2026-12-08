import { expect, test } from './fixtures'
import {
  caretInEditor,
  dirtyDot,
  editor,
  editorDoc,
  editorVisibleText,
  openNote,
  tabFor,
} from './support/ui'

const TS = String.raw`\d{4}-\d{2}-\d{2}T\d{2}:\d{2}`
const OLD = '2026-01-01T10:00'
const FM = '---\ncreated: 2026-12-08T10:56\n---\n'

test.use({
  settings: { autoSave: false },
  vaultFiles: {
    'Items.md': '- ',
    'Stamped.md': `- old {at:${OLD}}\n- other\n`,
    'Mixed.md': [
      '# Heading',
      '',
      'a paragraph',
      '',
      '```',
      '- in code',
      '```',
      '',
      '    - indented code',
      '',
      'tail',
    ].join('\n'),
    'Todo.md': `- [ ] task {at:${OLD}}\n`,
    'Front.md': `${FM}Body text\nsecond\n`,
    'Wrap.md': `- ${'long item text '.repeat(40)}{at:${OLD}}\n- next\n`,
  },
})

const label = (page: import('@playwright/test').Page) => page.locator('.cm-content .cm-item-stamp')

test('typing an item and pressing Enter stamps it: on disk, as a label, never as raw text', async ({
  page,
  vault,
}) => {
  await openNote(page, 'Items')
  await caretInEditor(page, 2)
  await page.keyboard.type('alpha')
  await page.keyboard.press('Enter')

  await expect
    .poll(() => editorDoc(page))
    .toMatch(new RegExp(String.raw`^- alpha \{at:${TS}\}\n- $`))
  await expect(label(page)).toHaveCount(1)
  await expect(label(page)).toHaveText(/^\d{2}\.\d{2} \d{2}:\d{2}$/)
  expect(await editorVisibleText(page)).not.toContain('{at:')
  expect(await editorVisibleText(page)).not.toContain('{')
  await expect(label(page)).toHaveAttribute('title', /^Written .+ \d{4} \d{2}:\d{2}$/)

  await page.keyboard.press('Control+s')
  await expect
    .poll(async () => vault.read('Items.md'))
    .toMatch(new RegExp(String.raw`^- alpha \{at:${TS}\}\n- $`))
})

test('one Ctrl+Z after Enter removes the stamp together with the line break', async ({ page }) => {
  await openNote(page, 'Items')
  await caretInEditor(page, 2)
  await page.keyboard.type('alpha')
  await page.keyboard.press('Enter')
  await expect.poll(() => editorDoc(page)).toContain('{at:')
  await page.keyboard.press('Control+z')
  await expect.poll(() => editorDoc(page)).toBe('- alpha')
})

test('editing a stamped item sets ed on leaving; one Ctrl+Z reverts the edit and the stamp', async ({
  page,
}) => {
  await openNote(page, 'Stamped')
  await caretInEditor(page, 0)
  await page.keyboard.press('End')
  await page.keyboard.type('X')
  // Typing at the line end lands in front of the hidden marker.
  await expect.poll(() => editorDoc(page)).toBe(`- oldX {at:${OLD}}\n- other\n`)
  await page.keyboard.press('ArrowDown')
  await expect
    .poll(() => editorDoc(page))
    .toMatch(new RegExp(String.raw`^- oldX \{at:${OLD}\|ed:${TS}\}\n- other\n$`))
  await expect(label(page).first()).toHaveText(/^01\.01 10:00 · ✎ \d{2}\.\d{2} \d{2}:\d{2}$/)
  await expect(label(page).first()).toHaveAttribute('title', /Written .* · Edited /)

  await page.keyboard.press('Control+z')
  await expect.poll(() => editorDoc(page)).toBe(`- old {at:${OLD}}\n- other\n`)
})

test('visiting items without editing writes nothing and does not dirty the note', async ({
  page,
}) => {
  await openNote(page, 'Stamped')
  await caretInEditor(page, 0)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  expect(await editorDoc(page)).toBe(`- old {at:${OLD}}\n- other\n`)
  await expect(dirtyDot(tabFor(page, 'Stamped'))).toHaveCount(0)
})

test('headings, paragraphs and code are never stamped', async ({ page }) => {
  await openNote(page, 'Mixed')
  const original = await editorDoc(page)
  for (const anchor of ['Heading', 'paragraph', 'in code', 'indented code']) {
    await caretInEditor(page, anchor)
    await page.keyboard.press('End')
    await page.keyboard.type('!')
  }
  await caretInEditor(page, 'tail')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowDown')
  const doc = await editorDoc(page)
  expect(doc).not.toContain('{at:')
  expect(doc).not.toBe(original)
  expect(await editorVisibleText(page)).not.toContain('{at:')
})

test('a checked todo with an item stamp toggles cleanly both ways', async ({ page }) => {
  await openNote(page, 'Todo')
  const box = page.locator('.cm-checkbox-widget').first()
  await box.click()
  await expect
    .poll(() => editorDoc(page))
    .toMatch(
      new RegExp(String.raw`^- \[x\] task ✓ \d{2}\.\d{2}\.\d{4} \d{2}:\d{2} \{at:${OLD}\}\n$`),
    )
  await expect(label(page)).toHaveCount(1)
  await page.locator('.cm-checkbox-widget').first().click()
  await expect.poll(() => editorDoc(page)).toBe(`- [ ] task {at:${OLD}}\n`)
})

test('frontmatter is invisible and survives select-all + delete', async ({ page }) => {
  await openNote(page, 'Front')
  expect(await editorVisibleText(page)).not.toContain('created')
  expect(await editorVisibleText(page)).not.toContain('---')
  await expect(page.locator('.cm-content .cm-line').first()).toHaveText('Body text')

  await page.keyboard.press('Control+a')
  await page.keyboard.press('Delete')
  await expect.poll(() => editorDoc(page)).toBe(FM)

  await page.keyboard.press('Control+Home')
  await page.keyboard.press('Backspace')
  expect(await editorDoc(page)).toBe(FM)
  await page.keyboard.type('new text')
  await expect.poll(() => editorDoc(page)).toBe(`${FM}new text`)
})

test('a long item wraps to the left of its stamp, text does not move', async ({ page }) => {
  await openNote(page, 'Wrap')
  const geometry = await page.evaluate(() => {
    const line = document.querySelector('.cm-content .cm-line') as HTMLElement
    const stamp = line.querySelector('.cm-item-stamp') as HTMLElement
    // Only the text nodes: skip the widget's own rects.
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT)
    let textRight = 0
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (stamp.contains(n)) continue
      const rr = document.createRange()
      rr.selectNodeContents(n)
      for (const r of Array.from(rr.getClientRects())) textRight = Math.max(textRight, r.right)
    }
    const s = stamp.getBoundingClientRect()
    return { textRight, stampLeft: s.left, lineHeight: line.getBoundingClientRect().height }
  })
  expect(geometry.lineHeight).toBeGreaterThan(40) // wrapped onto several lines
  expect(geometry.textRight).toBeLessThanOrEqual(geometry.stampLeft)
})

test.describe('setting off', () => {
  test.use({ settings: { autoSave: false, itemTimestamps: false } })

  test('no new stamps are written, existing ones still render', async ({ page }) => {
    await openNote(page, 'Stamped')
    await caretInEditor(page, 0)
    await page.keyboard.press('End')
    await page.keyboard.type('X')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.type('Y')
    await page.keyboard.press('ArrowUp')
    await expect.poll(() => editorDoc(page)).toBe(`- oldX {at:${OLD}}\n- otherY\n`)
    await expect(label(page)).toHaveCount(1)
    await expect(editor(page)).toBeVisible()
  })
})
