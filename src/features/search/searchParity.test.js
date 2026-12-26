import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchFixture } from './searchEngineTestSupport.js';
import { copySearchResults, extractSearchResults } from './searchResultOperations.js';

for (const streamed of [false, true]) {
  const fixture = (t, text) => {
    const f = searchFixture(text);
    f.model.streamed = streamed;
    t.after(() => f.dispose());
    return f;
  };
  test('count above the result list limit, streamed=' + streamed, async t => {
    const f = fixture(t, 'INFO\n'.repeat(23567));
    await f.engine.collect({ query: 'INFO' });
    const r = f.last('searchMatches');
    assert.equal(r.totalMatches, 23567);
    assert.equal(r.matches.length, 20000);
    assert.equal(r.isTruncated, true);
    if (!streamed) {
      f.editor.setSelection({ startLineNumber: 23000, startColumn: 1, endLineNumber: 23000, endColumn: 5 });
      f.engine.findNext({ query: 'INFO' });
      assert.equal(f.selection.startLineNumber, 23001);
      await f.engine.replaceAll({ query: '(INFO)(?=\\n|$)', isRegex: true, replaceText: 'log-$1' });
      assert.equal(f.model.getValue(), 'log-INFO\n'.repeat(23567));
    }
  });
  for (const action of ['replaceOne', 'replaceAll']) {
    test(action + ' respects surrounding text and named groups, streamed=' + streamed, async t => {
      const f = fixture(t, 'INFO id=123');
      await f.engine[action]({ query: 'INFO(?= id)', isRegex: true, replaceText: 'WARN' });
      assert.equal(f.model.getValue(), 'WARN id=123');
      await f.engine[action]({ query: '(?<=id=)(?<n>\\d+)', isRegex: true, replaceText: '$<n>-$1-$$-$&' });
      assert.equal(f.model.getValue(), 'WARN id=123-123-$-123');
    });
  }
  test('copy and extract read complete source rows, reject a changed file, streamed=' + streamed, async t => {
    const text = '甲'.repeat(1300) + 'INFO' + '尾'.repeat(1198);
    const f = fixture(t, text);
    await f.engine.collect({ query: 'INFO' });
    const results = f.last('searchMatches');
    const opts = { results, model: f.model, isCurrent: () => true };
    let copied, extracted;
    const platform = { async writeClipboardText(value) { copied = value.text; } };
    await copySearchResults({ ...opts, platform });
    await extractSearchResults({ ...opts, session: { makeId: () => 'doc', async createDocument(d) { extracted = d.text; } } });
    assert.equal(copied, text);
    assert.equal(extracted, text);
    f.model.setValue('new text');
    await assert.rejects(copySearchResults({ ...opts, platform }), { localizationKey: 'app.search.results_changed' });
  });
}
