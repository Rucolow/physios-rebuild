// Run with Playwright and Chrome installed. Supply a synthetic player's URL
// with an unfinished first exercise. Do not log the link or any page text.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const url = process.env.QA_PLAYER_URL
if (!url) throw new Error('QA_PLAYER_URL is required')
const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const scenario of ['early', 'cancel', 'save-data', 'normal']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    const faults = []
    const warm = []
    let writes = 0
    page.on('pageerror', error => {
      const react = error.message.match(/Minified React error #\d+/)?.[0]
      const chunk = error.stack?.match(/_next\/static\/chunks\/[\w./%-]+\.js:\d+:\d+/)?.[0]
      console.error(scenario, error.name, react ?? '', chunk ?? '')
      faults.push(error.name)
    })
    page.on('request', request => {
      if (request.method() === 'POST') writes++
      if (request.resourceType() === 'fetch' && request.url().includes('/motion/')) warm.push(request.url())
    })
    if (scenario === 'save-data') {
      await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }))
    }
    const delayed = scenario === 'early' || scenario === 'cancel'
    let resume
    const gate = new Promise(resolve => { resume = resolve })
    if (delayed) await page.route('**/*.js*', async route => {
      await gate
      await route.continue()
    })
    await page.goto(url, { waitUntil: 'commit' })
    const first = page.locator('.move-label').first()
    await first.waitFor()
    if (delayed) {
      await first.click()
      if (scenario === 'cancel') await page.keyboard.press('Escape')
      resume()
    }
    await page.waitForLoadState('load')
    await page.waitForFunction(() => !window.__physiosPreviewReady)
    if (!delayed) {
      if (scenario === 'normal') await page.waitForFunction(() =>
        performance.getEntriesByType('resource').some(r => r.name.includes('/motion/')))
      assert.equal(warm.length, scenario === 'save-data' ? 0 : 1)
      await first.click()
    }
    if (scenario === 'cancel') {
      assert.equal(await page.locator('video').count(), 0)
    } else {
      await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0)
      assert.equal(await page.locator('[role=dialog]').count(), 1)
    }
    assert.equal(writes, 0)
    assert.deepEqual(faults, [])
    console.log(scenario, 'PASS')
    await page.close()
  }
} catch (error) {
  // Browser exceptions can include a signed player link.
  console.error('First play check failed', error.name, error.code ?? '')
  process.exitCode = 1
} finally {
  await browser.close()
}
