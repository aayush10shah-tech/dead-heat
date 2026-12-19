/**
 * Candidate names. Two spellings that a person would read as the same name must
 * never be counted as two candidates, because that splits one candidate's vote.
 */

// Controls, lone surrogates and invisible formatting marks. The zero-width
// joiners U+200C and U+200D are let through: Hindi and Persian names need them.
const HIDDEN = /(?![\u200c\u200d])[\p{Cc}\p{Cf}\p{Cs}]/u;

/** Trim, collapse runs of white space, and settle on one Unicode form. */
export function cleanName(raw) {
  return raw.replace(/\s+/g, ' ').trim().normalize('NFC');
}

export function hasHiddenCharacters(name) {
  return HIDDEN.test(name);
}

/** Names with the same key look the same to a reader: "ANA", "ana", "Ａna". */
export function lookAlikeKey(name) {
  return cleanName(name.normalize('NFKC').replace(/[\u200c\u200d]/g, ''))
    .toUpperCase()
    .toLowerCase();
}
