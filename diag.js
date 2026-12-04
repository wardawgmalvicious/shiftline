const SL = require('./core.js'), LEVELS = require('./levels.js');
LEVELS.forEach((def) => {
  const L = SL.buildLevel(def);
  for (const h of [false, true]) {
    const S = SL.newState(L); while (!S.dead && !S.done) SL.step(L, S, h);
    console.log(def.name, h ? 'always-hold' : 'no-input', 'ends x=' + S.x.toFixed(1), S.done ? 'DONE' : S.cause);
  }
});
