import { expect, test } from './fixtures'
import {
  editorDoc,
  editorVisibleText,
  formatToolbar,
  openNote,
  RAW_MARKER_RE,
  selectInEditor,
} from './support/ui'

// Hidden markers are atomic, so a mouse drag over a formatted word easily
// starts before `{align:…}` / `{color:…}` or ends past `{/color}`. Formatting
// that selection must still nest the new markers inside the existing ones.
const DOC = 'intro line\n{align:center}{color:purple}abc{/color}\n'
const NESTED = 'intro line\n{align:center}{color:purple}==abc=={.teal}{/color}\n'

test.use({
  settings: { autoSave: false },
  vaultFiles: { 'Color.md': DOC },
})

// 11 = line start (before {align}), 39/42 = around "abc", 50 = after {/color}.
for (const [from, to] of [
  [39, 50],
  [11, 42],
  [11, 50],
] as const) {
  test(`highlight over a selection ${from}-${to} that crosses hidden markers nests inside them`, async ({
    page,
  }) => {
    await openNote(page, 'Color')
    await selectInEditor(page, { from, to })
    await expect(formatToolbar(page)).toBeVisible()
    await formatToolbar(page).getByTitle('Background color', { exact: false }).first().click()
    await formatToolbar(page).getByTitle('Background: teal', { exact: false }).first().click()
    await expect.poll(() => editorDoc(page)).toBe(NESTED)
    expect(await editorVisibleText(page)).not.toMatch(RAW_MARKER_RE)
    await expect(page.locator('.cm-content .cm-line').nth(1)).toHaveCSS('text-align', 'center')

    // Deleting the word removes every marker that belonged to it.
    await page.locator('.cm-content .cm-line').nth(1).click()
    await page.keyboard.press('End')
    for (let i = 0; i < 3; i++) await page.keyboard.press('Backspace')
    await expect.poll(() => editorDoc(page)).toBe('intro line\n{align:center}\n')
  })
}
