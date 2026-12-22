'use strict';
const assert = require('node:assert/strict');
const {compose} = require('../package/air-copy.js');
const t = {project:'One', state:'asks', title:'Dock', feature:'Ramp', tool:'Studio', model:'Model A',
  id:'SecretID', said:'Earlier words', doing:'SecretWork', question:{text:'PrivateQuestion'},
  makes:[{src:'vault970/Raven800.jpg'}]};
const selected = [t];
const draft = {selected, behind:true, order:'', answer:'', sample:true};
const approved = compose(draft);
assert.match(approved,/Example/);
assert.match(approved,/Platform: Studio/);
assert.match(approved,/Model: Model A/);
assert.match(approved,/Last prompt: Earlier words/);
assert.match(compose({...draft,order:'Keep dusk'}),/Next note: Keep dusk/);
assert.doesNotMatch(approved,/Secret|vault970|Raven800|PrivateQuestion/);
selected.push({project:'Two',said:'CedarProject815'});
draft.answer='AmberAnswer710';
t.said='OceanOrder729';
for (const word of ['CedarProject815','AmberAnswer710','OceanOrder729']) {
  assert.ok(!approved.includes(word));
  assert.ok(compose(draft).includes(word));
}
assert.doesNotMatch(compose({...draft,behind:false}),/Earlier|Cedar|Amber|Ocean|Model A/);
assert.throws(()=>compose({...draft,order:'vault970/Raven800.jpg'}));
assert.throws(()=>compose({...draft,order:'hidden\u202eend'}));
assert.throws(()=>compose({...draft,order:'x'.repeat(5000)}));
assert.equal(compose({selected:[],behind:false}),'');
console.log('PASS frozen words, exclusions, path and control character checks');
