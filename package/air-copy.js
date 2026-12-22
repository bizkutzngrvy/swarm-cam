'use strict';
// The public copy is a string built from named fields. Reports stay on the desk.
const AirCopy = (() => {
  function compose({selected, behind, order, answer, sample}) {
    const cards = selected.map(t => {
      const words = ['Project: ' + t.project];
      if (behind) {
        for (const [label, value] of [['Feature', t.feature], ['Thread', t.title],
          ['Platform', t.tool], ['Model', t.model], ['Last prompt', t.said]]) {
          if (value) words.push(label + ': ' + value);
        }
      }
      return words.join('\n');
    });
    if (behind && answer) cards.push('Answer: ' + answer);
    if (behind && order) cards.push('Next note: ' + order);
    if (!cards.length) return '';
    const text = (sample ? 'Example' : 'Project update') + '\n\n' + cards.join('\n\n');
    if (/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/.test(text))
      throw Error('Remove hidden control characters before release.');
    if (/[\\/]|\.(?:jpg|jpeg|webp|png|mp4|webm)\b/i.test(text))
      throw Error('Remove paths and media filenames before release.');
    if (text.length > 920 || text.split('\n').length > 24)
      throw Error('Choose fewer details so viewers can read every line.');
    return text;
  }
  return {compose};
})();
if (typeof module !== 'undefined') module.exports = AirCopy;
