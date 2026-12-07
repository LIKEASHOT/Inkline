import { expect, it } from 'vitest'
import { parseReference } from '../src/main/reference-parser'

it('joins Chinese and ASCII boundaries and strips headings and comments', () => {
  const result = parseReference('intro', [
    '# 章节', '<!-- ink:p1.s1 slot=method -->', ' 中 ', '英Large', 'Language', 'Models', '2',
    '', '# 小节', '<!-- unrelated', 'comment -->模型', '结<!-- 编辑 -->尾'
  ].join('\n'), 12)
  expect(result.sentences[0]).toMatchObject({ id: 'p1.s1', slot: 'method', text: '中英Large Language Models 2模型结尾' })
  expect(result.mtimeMs).toBe(12)
  expect(parseReference('x', '<!-- ink:p1.s1 -->\nabc').sentences[0].hash).toBe('a9993e364706')
})

it('retains separate preamble blocks with or without anchors', () => {
  const prefix = '# 说明\r\n一\r\n段\r\n\r\n第二段'
  for (const raw of [prefix, prefix + '\r\n<!-- ink:p1.s1 -->\r\n句子']) {
    expect(parseReference('x', raw).unanchored).toEqual(['一段', '第二段'])
  }
  expect(parseReference('x', null)).toMatchObject({ exists: false, sentences: [], mtimeMs: null })
  expect(parseReference('x', '').exists).toBe(true)
})

it('orders numeric identifiers and suffixes, and warns on duplicate and malformed anchors', () => {
  const ids = ['p10.s1', 'p1.s12', 'p1.s2b', 'p1.s3', 'p1.s2', 'p1.s2a', 'p1.s2']
  const raw = ids.map((id, i) => '<!-- ink:' + id + ' -->\n句' + i).join('\n') +
    '\n<!-- ink:p1.s2ab -->\n<!-- ink:p0.s3 -->'
  const result = parseReference('intro', raw)
  expect(result.sentences.map(s => s.id)).toEqual(['p1.s2', 'p1.s2a', 'p1.s2b', 'p1.s3', 'p1.s12', 'p10.s1'])
  expect(result.sentences[0].text).toBe('句4')
  expect(result.warnings).toHaveLength(3)
})
