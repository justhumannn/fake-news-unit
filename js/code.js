/* 완료 코드 생성·검증 (game.js 와 verify.html 이 함께 사용)
 * 형식: FN-<사건ID들><점수 3자리>-<검증 문자 4자리>   예) FN-B075-7KQM
 * 검증 문자는 사건ID·점수·config.json 의 codeSalt 로 계산하므로,
 * 점수를 임의로 고친 코드는 verify.html 에서 '유효하지 않음'으로 표시된다. */
(function () {
  const ALPH = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

  function fnv(s) {
    let h = 0x811c9dc5;
    for (const ch of s) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
    return h >>> 0;
  }

  function check(salt, ids, score) {
    let h = fnv(`${salt}|${ids}|${score}`), out = '';
    for (let i = 0; i < 4; i++) { out += ALPH[h % ALPH.length]; h = Math.floor(h / ALPH.length); }
    return out;
  }

  function make(salt, ids, score) {
    const s = String(Math.max(0, Math.min(999, score))).padStart(3, '0');
    return `FN-${ids}${s}-${check(salt, ids, +s)}`;
  }

  function parse(salt, code) {
    const m = /^FN-([A-Z]+)(\d{3})-([A-Z0-9]{4})$/.exec(String(code).trim().toUpperCase());
    if (!m) return null;
    const [, ids, s, chk] = m;
    return { ids, score: +s, valid: check(salt, ids, +s) === chk };
  }

  window.FNCode = { make, parse };
})();
