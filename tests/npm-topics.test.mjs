import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runIngest } from '../ingest/index.mjs'

async function catalog(t, keywords) {
  const out = mkdtempSync(join(tmpdir(), 'market-keywords-'))
  t.after(() => rmSync(out, { recursive: true, force: true }))
  const plugin = {
    name: 'chart', owner: 'studio', npm: '@studio/chart', url: 'https://github.com/studio/chart',
    category: 'tools', description: 'A chart plugin for viewing local datasets.',
    stars: 1000, topics: ['CSV'], added: '2026-01-01', install: 'dsh plugin add @studio/chart',
  }
  const fetchImpl = async url => {
    if (url === 'https://awesome-dsh-plugin.com/plugins.json') return Response.json({ plugins: [plugin] })
    if (url.startsWith('https://registry.npmjs.org/-/v1/search?')) {
      return Response.json({ objects: [
        { package: { name: '@studio/chart', keywords } },
        { package: { name: '@other/chart', keywords: ['separate'] } },
      ] })
    }
    return new Response(null, { status: 404 })
  }
  await runIngest({ out, fetchImpl, discover: false, admission: false, log: () => {} })
  return JSON.parse(readFileSync(join(out, 'catalog.json'), 'utf8')).plugins
}

test('a curated winner keeps searchable npm keywords without changing ranking or installation', async t => {
  const baseline = await catalog(t, undefined)
  const rows = await catalog(t, [' csv ', '数据看板', 'Data-Viz', 'data-viz', '', null, 7, 'x'.repeat(200)])
  const chart = rows.find(p => p.npm === '@studio/chart')
  assert.equal(chart.sourceId, 'awesome-dsh-plugin')
  assert.deepEqual(chart.topics, ['CSV', '数据看板', 'Data-Viz'])
  assert.deepEqual(rows.find(p => p.npm === '@other/chart').topics, ['separate'])
  const withoutTopics = ({ topics, ...rest }) => rest
  assert.deepEqual(rows.map(withoutTopics), baseline.map(withoutTopics))
})
