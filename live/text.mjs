// Every word that reaches the page passes through here. Paths become bare names, secrets and commands go away.
import os from 'node:os';
import { own } from './tail.mjs';

const HIDDEN = '[hidden]';
const SECRETS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\b(?:sk|pk|rk)[-_](?:ant|proj|live|test|or|svcacct)?[-_]?[A-Za-z0-9_-]{12,}/g,
  /\b(?:gh[pousr]_|github_pat_|glpat-|npm_|hf_|whsec_|xox[a-z]-|xapp-|AKIA|ASIA|AIza|ya29\.|SG\.|dop_v1_|shpat_|lin_api_|r8_)[A-Za-z0-9_.-]{8,}/g,
  /\beyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}(?:\.[A-Za-z0-9_-]*)?/g,
  /\b(?:bearer|basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi,
];
// A value: in quotes as a whole (also when the end is missing), else up to the next space. A mark that ends a sentence stays.
const VALUE = String.raw`(?:"[^"\n]*(?:"|$)|'[^'\n]*(?:'|$)|\u201c[^\u201d\n]*(?:\u201d|$)|\x60[^\x60\n]*(?:\x60|$)|\([^)\n]*(?:\)|$)|\[hidden\]|[^\s"',;)\]}]*[^\s"',;)\]}?!.:])`;
const LABELS = String.raw`pass(?:words?|wds?|phrases?|codes?)|pwds?|pw|pins?|secrets?|tokens?|cookies?|credentials?|(?:api|access|private)[ _-]?keys?|session[ _-]?(?:id|key)s?|dsn`;
const WORDS = `(?:pass|${LABELS})`;                // "pass" alone is an everyday word: "the first pass is done"
// What stands before the label in a longer name stays on the page as it is, so the search starts at the label. That keeps it quick.
const LABEL = String.raw`(?<![A-Za-z0-9])(?:${LABELS})(?:[_-][A-Za-z0-9]+)*["'\x60]?`;
const QUOTED = String.raw`(?:\\"(?:[^"\\]|\\[^"]){0,300}\\"|"+(?:[^"\\]|\\.){1,300}"+|'(?:[^'\\]|\\.){1,300}'|\u201c[^\u201d]{0,300}\u201d|\x60[^\x60]{1,300}\x60)`;
// Up to the end of the sentence or the next comma, and past a comma when a word with a digit follows.
const PHRASE = String.raw`(?:(?![.!?]+(?:\s|$))[^\n,;])+(?:(?:[,;]\s*(?:(?:and|or)\s+)?|\s+(?:and|or)\s+)(?=[^\s,;]*\d)[^\s,;?!]+)*`;
// "password: hunter2", "API_KEY=abc", "the token is abc 123". The word stays, the value goes.
const NAMED = [
  // In quotes, however it is said and written: it goes as one unit, with the line ends and the marks in it.
  new RegExp(String.raw`((?<![A-Za-z0-9])${WORDS}(?:[_-][A-Za-z0-9]+)*(?:\\?["'\x60])?\s*(?:(?:=>|:=|=|:|[-\u2013]|is|are|was|were|of|to\s+be|to\s+use)\s*){0,3}(?<=[\s=:>\u2013-]))${QUOTED}(?:\s*(?:,|/|&|and|or)\s*${QUOTED}(?!\s*:))*`, 'gis'),
  new RegExp(String.raw`(${LABEL}(?:\s*(?::=|=>|=|:))\s+)(?!["'\x60\u201c(\s]|\[hidden\])${PHRASE}`, 'gi'),
  new RegExp(String.raw`(${LABEL}\s+(?:is|are|was|were)(?:\s*:)?\s+)(?!\s|\[hidden\])${PHRASE}`, 'gi'),
  /(\bpass\s+(?:is|was)\s+)(?=[^\s,;]*\d)(?=[^\s,;]*[A-Za-z])[^\s,;?!]+/gi,
  new RegExp(String.raw`((?<=--?(?:[A-Za-z0-9]+[_-])*)(?:${WORDS}|auth)(?:[_-][A-Za-z0-9]+)*(?:\s*=\s*|\s+))${VALUE}`, 'gi'),
  new RegExp(String.raw`((?<![A-Za-z0-9])${WORDS}(?:[_-][A-Za-z0-9]+)*["'\x60]?\s*(?:=|:)\s*)${VALUE}`, 'gi'),
  /(\b(?:password|passcode|passphrase|pin|secret|token|api[ _-]?key)\s+(?:[-\u2013]\s+)?)(?=[^\s?!,;]*\d)[^\s?!,;]+/gi,
];
const IN_TAG = new RegExp(String.raw`(<([\w-]*${WORDS}[\w-]*)>)[^<]+(?=<\/\2>)`, 'gi');
// NAME=value and "--host db.internal": what a setting is called may be seen, what it holds may not.
const SETTINGS = [
  new RegExp(String.raw`((?<![\w<>!=+*/-])[A-Za-z_][\w.-]*=)(?![=>])${VALUE}`, 'g'),
  new RegExp(String.raw`(\b[A-Z][A-Z0-9]*_[A-Z0-9_]+\s*[:=]\s*)(?![=>])${VALUE}`, 'g'),
  new RegExp(String.raw`((?<!\S)--?[A-Za-z][\w-]*=)${VALUE}`, 'g'),
  /((?<!\S)--?[A-Za-z][\w-]*\s+)(?!-)(?=[^\s?!,;]*(?:[\d@\\/]|[.:][^\s?!,;]))[^\s?!,;]+/g,
];
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const LONG = /[A-Za-z0-9_+=-]{24,}/g;

// ---- commands
const SUB = 'run|install|uninstall|ci|test|start|stop|publish|add|remove|exec|init|update|upgrade|build|dev|login|logout|link|pack|create|deploy';
const GIT = 'push|pull|commit|clone|checkout|switch|merge|rebase|reset|fetch|add|stash|branch|tag|log|diff|status|init|remote|show|restore|cherry-pick|revert|rm|mv|clean|config|worktree|bisect|blame|submodule';
const PROSE = 'requests?|keys?|results?|commands?|rights|errors?|calls?|access|connections?|sessions?|configs?|scripts?|players?|setup|history|pages?';
const GLUE = 'and|or|then|now|to|with|for|before|after|on|in|into|so|first|again|when|if|which|that|once|instead|because|but|while|from|at|as|is|are|was|does|fails|failed|please|next|too|also|here|there|yet|will|it|this|these|the|a|an|my|your|of';
const STARTS = new RegExp(String.raw`(?<![\w./@-])(?:${[
  `git[ \\t]+(?:-\\S|(?:${GIT})\\b)`,
  `(?:npm|pnpm|yarn|bun|pip3?|uv|poetry|gem|brew|apt|apt-get|cargo|docker|podman|vercel|netlify|wrangler|heroku|firebase|supabase)[ \\t]+(?:-\\S|(?:${SUB}|compose|push|ps|sync|clippy|fmt|dlx|i)\\b)`,
  'gh[ \\t]+(?:pr|issue|repo|release|auth|api|run|workflow|secret|gist)\\b', 'go[ \\t]+(?:mod|vet|fmt)\\b', 'go[ \\t]+(?:run|build|test|get|install)[ \\t]+\\S*[./]',
  'terraform[ \\t]+(?:apply|plan|destroy|init)\\b', 'aws[ \\t]+(?:s3|s3api|ec2|iam|sts|ssm|lambda|ecs|eks|rds|logs|configure|secretsmanager)\\b', '(?:gcloud|az)[ \\t]+[a-z][\\w-]*[ \\t]+[a-z][\\w-]*-', '[a-z]{3,}-[a-z]{3,}[ \\t]+-[a-z]{3,}',
  `(?<!\\b(?:a|an|the|my|your|our|this|that|no|its)[ \\t])(?:sudo|npx|uvx|rm|mv|cp|cd|ls|chmod|chown|curl|wget|ssh|scp|rsync|kubectl|psql|mysql|sed|awk|grep|systemctl|mkdir|rmdir|ffmpeg|echo|powershell)[ \\t]+(?!(?:${GLUE}|${PROSE})\\b)\\S`,
  '(?:sudo|npx|rm|curl|wget|ssh|scp|make|node|deno|python3?|ruby|perl|php|bash|sh|zsh|open|find|tar|kill|tail|head|cat|sort|docker|kubectl|cargo|go|bun|psql|mysql|ffmpeg|blender|aws|gcloud|terraform)[ \\t]+-{1,2}[A-Za-z0-9]',
  '(?:node|deno|python3?|ruby|perl|php|bash|sh|zsh|cat|source)[ \\t]+[\\w./~\\\\-]*\\.[A-Za-z]\\w{0,4}\\b', 'kill[ \\t]+\\d+',
].join('|')})|(?<=\b(?:run|execute|running)[ \t])(?!(?:${GLUE})\b)[a-z./][\w./-]*(?=(?:[ \t]+[^\s?!,]+){0,6}?[ \t]+--?[A-Za-z])`, 'gi');
const PIECE = /[ \t]*((?:"[^"\n]*"|'[^'\n]*'|[^\s"'])+|["'])/y;
const STOPS = new RegExp(`^(?:${GLUE})[?!.,;:)]*$`, 'i'), JOINS = /^(?:&&|\|\|?|;|>>?|<|2>&1)$/;

/** "Shall I run git push now?" becomes "Shall I run a command now?": the sense stays, the command goes. */
function maskCommands(text) {
  let out = '', at = 0;
  STARTS.lastIndex = 0;
  for (let m; (m = STARTS.exec(text));) {
    let end = m.index, joined = true;
    for (let i = 0; i < 60; i++) {
      PIECE.lastIndex = end;
      const piece = PIECE.exec(text);
      if (!piece || i > 1 && !joined && STOPS.test(piece[1])) break;
      const mark = /[?!,:)]+$|(?<=[^.\s])\.+$/.exec(piece[1]);
      joined = JOINS.test(piece[1]) || /;$/.test(piece[1]);
      end = PIECE.lastIndex;
      if (mark && !joined) { end -= mark[0].length; break; }
    }
    out += text.slice(at, m.index) + 'a command';
    STARTS.lastIndex = at = Math.max(end, m.index + 1);
  }
  return out + text.slice(at);
}

const CODE_LINE = /^\s*(?:(?:export\s+)?(?:const|let|var)\s+[\w${},\s[\]]+=|import\s.+\sfrom\s+["']|import\s*\{|#include\s*<|(?:async\s+)?function\s+\w+\s*\(|def\s+\w+\s*\(|(?:SELECT\s.+\sFROM|INSERT\s+INTO|UPDATE\s+\S+\s+SET|DELETE\s+FROM|(?:CREATE|DROP|ALTER)\s+(?:TABLE|DATABASE))\s)|[;{]\s*$|=>|\(\)\s*[;{]/;
const PROGRAMS = /^(?:adb|apt|apt-get|awk|aws|bash|blender|brew|bun|cargo|cat|cd|chmod|chown|claude|cmake|codex|cp|curl|deno|docker|dotnet|echo|ffmpeg|find|flutter|gcloud|gem|gh|git|go|gradle|grep|head|heroku|java|kill|kubectl|ls|make|mkdir|mv|mvn|mysql|node|npm|npx|open|perl|php|pip3?|pnpm|poetry|psql|pytest|python3?|rm|rmdir|rsync|ruby|scp|sed|sh|sleep|source|ssh|sudo|swift|systemctl|tail|tar|terraform|touch|tsc|uv|uvx|vercel|wget|wrangler|xargs|yarn|zsh)[ \t]/;
const CODE_WORD = /^(?:(?:if|for|while|switch|return|catch)\s*\(|(?:const|var|export|import|function|async|await|def|typeof|elif|struct|enum|void|int)\s|(?:SELECT|INSERT|UPDATE|DELETE|CREATE|DROP|ALTER)\s)/;
const PLAIN = /^(?:(?:\(?[\p{L}\p{N}\p{Emoji_Presentation}][\p{L}\p{M}\p{N}\p{Emoji_Presentation}\ufe0f_.'\u2019+#@-]*[,:!?)]*|[&\u2013-])(?: +|$))+$/u;
/** What stands between two ` marks: a file name and plain words stay, a command or a piece of code does not. */
function inline(code) {
  const c = code.trim(), path = AT_ROOT.test(c);
  if (/^(?:export\s+)?[A-Za-z_][\w.-]*=\S+$/.test(c)) return c;      // a setting: its value is hidden with the others
  if (maskCommands(c) !== c || commandStart(c) || PROGRAMS.test(c)) return 'a command';
  if (path && /\s/.test(c)) {                     // a folder or file with a space in its name, or a program and what it is told
    const last = baseName(c);
    return /\s[/~-]/.test(c) || PROGRAMS.test(last) || /\s/.test(last) && !/\.\w{1,5}$/.test(last) ? 'a command' : shortPath(c);
  }
  return /^[\p{L}\p{N}_.@/+#:~\\-]+$/u.test(c) || PLAIN.test(c) && !CODE_WORD.test(c) ? c : 'some code';
}

/** Text without its blocks of code. A block leaves a mark, so that a message that ends in one is known. */
const BLOCK = '\ue000';
export function withoutBlocks(text) {
  return String(text).replace(/(^|\n)[ \t>]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:\n[ \t>]*\2[`~]*[ \t]*(?=\n|$)|$)/g, `$1${BLOCK}`)
    .replace(/```[\s\S]*?(?:```|$)/g, BLOCK);
}

const PASTED = /`<\/?[\w-]+[^<>`\n]{0,300}>`|<(\/?)(?:pasted[\w-]*|quote|blockquote|document)\b[^<>]{0,300}>/gi;
/** Text without the words of others: pasted parts and quotes. A part that has only one of its two ends in view goes as well. */
export function withoutQuotes(text) {
  let out = '', at = 0, deep = 0;
  for (const m of text.matchAll(PASTED)) {
    if (m[1] === undefined || m[1] === '' && /\/>$/.test(m[0])) continue;      // a tag that is only talked about, or an empty one
    if (!m[1]) { if (!deep++) out += text.slice(at, m.index) + '\n'; continue; }
    if (deep) deep--; else out = '';
    at = m.index + m[0].length;
  }
  return (deep ? out : out + text.slice(at)).replace(/^[ \t]*(?:(?:[-*+]|\d+[.)])[ \t]+)*>.*$/gm, '');
}

const VERBS = /^(?:add|use|make|check|remove|support|fix|try|run|pass|set|why|what|when|how|the|does|do|should|can|is|it|implement|document|rename|change|handle|allow|drop|test|show|explain|please|help|let|i|we|a|an|and)$/i;
/** Real shell syntax: a prompt, a flag after a program, a setting in front, a pipe, or one of the two lines that need none of these. */
function commandStart(line) {
  const s = line.replace(/^\s*[$%>\u276f]\s+/, '').trim();
  if (s !== line.trim() && /^[$%\u276f]/.test(line.trim()) || /^\.{1,2}[\\/]\S/.test(s) || /^(?:export|set|env)\s+[A-Za-z_]\w*=/.test(s) || /^[A-Z_][A-Z0-9_]*=\S*(?:\s|$)/.test(s)) return true;
  if (/\s(?:&&|\|\|)\s|\$\(|\s\d?>{1,2}\s?[\w./-]+\.\w+$|\|\s*(?:grep|jq|sed|awk|head|tail|sort|wc|xargs|tee|less|sh|bash|python3?|node)\b/.test(s)) return true;
  if (/^(?:npm|pnpm|yarn|bun) run [\w:.-]+$/.test(s) || /^git (?:push|pull|fetch) [\w.-]+ [\w./-]+$/.test(s)) return true;
  const first = /^([a-z][\w.-]*)(?:\s+[\w./:@=-]+){0,3}?\s+--?[A-Za-z]/.exec(s)?.[1];
  return !!first && !VERBS.test(first);
}

/** The last part of a path, whichever slashes it uses. */
export function baseName(path) {
  return String(path ?? '').split(/[\\/]+/).filter(Boolean).pop() ?? '';
}

function looksRandom(word) {
  const digits = (word.match(/\d/g) || []).length;
  const kinds = [/\d/, /[a-z]/, /[A-Z]/].filter(x => x.test(word)).length;
  if (/^[0-9a-f-]{24,}$/i.test(word) && digits > 3) return true;      // a hash or a record number
  // Words joined by dashes are a name. A key has long parts with letters and digits mixed.
  return kinds > 1 && word.split(/[-_=+]/).some(p => p.length >= 16 && /\d/.test(p) && /[A-Za-z]/.test(p));
}

/** Text without the marks of HTML and Markdown. They may stand between the name of a secret and its value. ` stays for now. */
const unmark = text => text
  .replace(/<\/?[A-Za-z][^<>\n]{0,300}>/g, ' ')
  .replace(/!?\[([^\]\n]*)\]\([^)\n]*\)/g, '$1')
  .replace(/(?<=[A-Z])\\(?=_[A-Z])/g, '')
  .replace(/\*\*|~~(?=\S)|(?<=\S)~~|(?<!\w)__(?=\S)|(?<=\S)__(?!\w)/g, '')
  .replace(/(?<![\w*/\\.])\*([^\s*](?:[^*\n]{0,200}[^\s*])?)\*(?![\w*/\\.])/g, '$1')
  .replace(/(?<![\w/\\.])_([^\s_](?:[^\n]{0,80}?[^\s_])?)_(?![\w/\\.])/g, '$1');

const ADDRESS = /\b(?!file:)[a-z][a-z0-9+.-]*:\/\/([^\s/?#)"'>\]]+)[^\s)"'>\]]*/gi;
export function hideSecrets(text) {
  // A web address keeps its site name. The rest of it can carry a key.
  let s = String(text).replace(ADDRESS, (all, host) => host.split('@').pop().replace(/[?!.,;:]+$/, '') + (/[?!.,;:]+$/.exec(all)?.[0] ?? ''));
  for (const r of SECRETS) s = s.replace(r, HIDDEN);
  s = unmark(s.replace(IN_TAG, (_, name) => name + HIDDEN));
  for (const r of NAMED) s = s.replace(r, (_, name) => name + HIDDEN);
  return s.replace(EMAIL, HIDDEN).replace(LONG, w => (looksRandom(w) ? HIDDEN : w));
}

const HOME = os.homedir();
const HOME_NAME = baseName(HOME);
/** Is this the folder that holds everything a person has? Known by its shape too, for records from another system. */
export function isHome(path, home = HOME) {
  const p = String(path ?? '').replace(/(?:[\\/]\.?)+$/, '');
  return !!p && (p === home || /^(?:\/Users\/[^/]+|\/home\/[^/]+|\/root|[A-Za-z]:[\\/]Users[\\/][^\\/]+)$/i.test(p));
}

function shortPath(path) {
  const clean = path.replace(/[\\/]+$/, '');
  if (isHome(clean) || /^~$/.test(clean)) return 'the home folder';
  return baseName(clean) || 'a folder';
}

const ROOT = String.raw`(?:file:\/\/|[A-Za-z]:[\\/]|\\\\|~[\\/]|\/(?=[^/\s"'\x60]+\/|\/))`;
const AT_ROOT = new RegExp('^' + ROOT);
const QUOTED_PATHS = [['"', '"'], ["'", "'(?!\\w)"], ['\u201c', '\u201d'], ['\u2018', '\u2019(?!\\w)']].map(([from, to]) => new RegExp(`${from}(${ROOT}(?:(?!${to})[^\\n])*)(?:(${to})|$)`, 'gim'));
/** A path in quotes is one unit, and so is one with "\ " in it. The spaces in its folders do not end it. */
function wholePaths(text) {
  let s = text;
  for (const r of QUOTED_PATHS) s = s.replace(r, (all, path, end) => all[0] + shortPath(path) + (end ?? ''));
  return s.replace(/(?<![\w.~/\\-])(?:~|\/[^\s\\"'`<>|;,()\]/]+)?\/(?:\\[^\w\n]|[^\s\\"'`<>|;,()\]])+/g, path => (/\\[^\w\n]/.test(path) ? shortPath(path.replace(/\\(.)/g, '$1')) : path));
}

export function hidePaths(text) {
  let s = String(text);
  if (HOME.length > 3) {
    // The home folder first and as written, since a name in it can hold spaces.
    s = s.split(HOME + '/').join('~/').split(HOME + '\\').join('~\\').split(HOME).join('~');
  }
  return s
    .replace(/\bfile:\/\/\/?\S+/gi, m => shortPath(m.replace(/^file:\/\//i, '')))
    .replace(/(?<![A-Za-z0-9])[A-Za-z]:\\+(?:[^\\/:*?"'`<>|\n]{1,120}\\+)+[^\s"'`<>|)\],;\\]*/g, shortPath)
    .replace(/(?<![A-Za-z0-9])[A-Za-z]:[\\/][^\s"'`<>|)\],;]*/g, shortPath)
    .replace(/(?:\/Users|\/home|\/Volumes|\/private|\/tmp|\/var|(?<=(?:^|\s)-{1,2}[A-Za-z][\w-]*)~)\/[^\s"'`<>|)\],;?]*[^\s"'`<>|)\],;?.!:]/g, shortPath)
    .replace(/\\\\[^\s"'`<>|)\],;]+/g, shortPath)
    .replace(/(?<![A-Za-z0-9_.~/-])~(?!\/\.(?:claude|codex)(?![\w./\\-]))[\\/][^\s"'`<>|)\],;]*/g, shortPath)
    .replace(/(?<![A-Za-z0-9_.~/-])\/(?:[^\s"'`<>|)\],;/]+\/)+[^\s"'`<>|)\],;]*/g, shortPath)
    .replace(/(?<![\w./-])(?:[\w.-]+\/)+([\w.-]+\.[A-Za-z][A-Za-z0-9]{0,4})(?![\w/])/g, '$1')
    .replace(/(?<![A-Za-z0-9_.~/-])\/(?:Users|home|root|tmp|var|etc|opt|private|Volumes|mnt)\b/g, 'a folder')
    .replace(/(?<![A-Za-z0-9])-(?:Users|home)-[A-Za-z0-9_.-]+/g, 'a folder');
}

export function cut(text, max) {
  const chars = Array.from(text);                 // never through the middle of an emoji
  if (text.length <= max) return text;
  let out = '';
  for (const c of chars) { if (out.length + c.length > max - 1) break; out += c; }
  const space = out.lastIndexOf(' ');
  if (space > max * 0.6) out = out.slice(0, space);
  return out.replace(/[\s,;:.\u2013\u2014-]+$/, '') + '\u2026';
}

const READ = 4000;                                // no line on the page needs more
/** The boards ask again every few seconds about words that did not change. */
export function remember(work, most = 400) {
  const was = new Map();
  return (text, max) => {
    const key = max + ':' + text;
    if (was.has(key)) return was.get(key);
    const out = work(text, max);
    if (was.size >= most) was.delete(was.keys().next().value);
    was.set(key, out);
    return out;
  };
}

function pass(text, commands) {
  let s = hideSecrets(withoutQuotes(withoutBlocks(text))).split('\n').map(l => (CODE_LINE.test(l) ? 'some code' : l)).join('\n');
  s = wholePaths(s).replace(/`([^`\n]+)`/g, (_, code) => inline(code));
  s = (commands ? maskCommands(s) : s).replace(/\b(I|you|we|please) a command\b/gi, '$1 run a command').replace(/(\bsome code)(?:\s+some code)+/g, '$1');
  for (const r of SETTINGS) s = s.replace(r, (_, name) => name + HIDDEN);
  return hidePaths(s)
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ue000\ufeff]+/g, ' ')
    .replace(/__(?=\S)|(?<=\S)__|`/g, '')
    .replace(/(^|\s)#{1,6}\s+/g, '$1')
    .replace(/\s+/g, ' ').trim();
}

/** One line of safe text, or null. `commands`: whether words that read like a command inside a sentence go away too. */
export function clean(text, max = 160, commands = true) {
  if (typeof text !== 'string') return null;
  let s = text.length > READ ? text.slice(0, READ).replace(/\S+$/, '') : text;
  // Again until nothing changes: what one round takes away can uncover something.
  for (let i = 0, was = null; i < 4 && s !== was; i++) s = pass(was = s, commands);
  s = s.toWellFormed ? s.toWellFormed() : s;
  return s ? cut(s, max) : null;
}

// ---- what a person wrote, without the notes that programs put around it
const NOTE_BLOCKS = /<(system-reminder|ide_[a-z_]+|environment_context|user_instructions|INSTRUCTIONS|local-command-[a-z]+|command-message|command-contents|bash-[a-z]+|task-notification|attached_files?|skill|recommended_plugins|turn_aborted|subagent_notification|user_shell_command)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi;
const AGENT_SENT = /^\s*\[[^\]\n]{0,300}\bagent\b[^\]\n]{0,300}\bsent this message, not the user\.?\]\s*/i;
const HISTORY = /^\s*\[Historical [^\]\n]{0,300}\]\s*/;
const NOT_A_PROMPT = /^\s*(?:Context handoff \(|# AGENTS\.md instructions|This session is being continued from a previous conversation|\[Request interrupted|Caveat: The messages below)/;
const WORKER = /^(?:Act as|You are) (?:the|an?) [\w -]{1,40}sub-?agent\b/i;

/**
 * What an opening message is: { text, byAgent, worker } or null when no person or agent wrote it. It never leaves this program.
 * byAgent: the record itself says an agent sent it. worker: it starts a sub-agent.
 */
export function prompt(raw) {
  if (typeof raw !== 'string') return null;
  let s = raw.slice(0, 60000);
  if (NOT_A_PROMPT.test(s)) return null;
  const name = /<command-name>\s*(\/?[\w:.-]{1,80})\s*<\/command-name>/.exec(s);
  if (name) {
    const args = /<command-args>([\s\S]*?)<\/command-args>/.exec(s)?.[1]?.trim();
    if (!args) return null;                       // "/clear" and the like begin no work of their own
    s = name[1] + ' ' + args;
  }
  s = s.replace(NOTE_BLOCKS, ' ').replace(HISTORY, '');
  const byAgent = AGENT_SENT.test(s);
  s = s.replace(AGENT_SENT, '').replace(/^\s*(?:\[(?:Image|Pasted text)[^\]\n]*\]\s*)+/i, '').trim();
  if (!s) return null;
  return { text: own(s.slice(0, 4000)), byAgent, worker: byAgent && WORKER.test(s) };
}

const EMPTY = /\b(?:a command|some code|run|execute|then|and|or|now|please)\b|\[hidden\]|\b[\w.-]+=/gi;
/** The name that a tool keeps for a session, made safe, or null when it is a command or a piece of code. */
export const title = remember((text, max = 160) => {
  if (typeof text !== 'string') return null;
  const s = withoutQuotes(withoutBlocks(text)).trim();
  if (commandStart(s.split('\n')[0])) return null;
  const out = clean(s, max, false);
  return out && /[\p{L}\p{N}]/u.test(out.replace(EMPTY, '')) ? out : null;
});

const plain = text => String(text ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Is a name only the message that was typed, or the beginning of it? Then it is no name. */
export function sameWords(name, typed) {
  const a = plain(name), b = plain(typed);
  return !!a && (a === b || a.length >= 20 && b.startsWith(a));
}

/** The first of the names that may be shown, or null. */
export function firstName(names, typed) {
  for (const n of names) { const t = title(n); if (t && !sameWords(n, typed)) return t; }
  return null;
}

/** The question at the very end of a message, or null when it does not end in one. Code and pasted words do not count. */
export const endingQuestion = remember(text => {
  if (typeof text !== 'string' || !text.trim()) return null;
  // Secrets go before the text is taken apart. One that runs over a line end would leave a half.
  const own = hideSecrets(withoutQuotes(withoutBlocks(text)).slice(-6000)).replaceAll(BLOCK, '\n\n').slice(-READ).trim();
  const last = own.split(/\n\s*\n|\n(?=\s*(?:[-*#]|\d+[.)])\s)/).filter(p => p.trim()).pop() ?? '';
  if (!/[?\uff1f\u061f][\s)\]"'*_\u201d\u2019\u00bb]*$/.test(last.replace(/`[^`\n]*`/g, 'x'))) return null;
  const line = clean(last.replace(/^\s*(?:[-*]|\d+[.)])\s+/, ''), READ);
  if (!line) return null;
  const parts = line.split(/(?<=[.!?\u3002\uff01\uff1f\u061f]["')\]\u201d\u2019]?)\s+/u);
  let q = parts.pop();
  while (parts.length && q.length < 30) q = parts.pop() + ' ' + q;   // "Which one?" says nothing without the line before
  return q.length <= 300 ? q : cut(q, 300);
});

// ---- names of models
const word = w => (/^\d/.test(w) ? w : w[0].toUpperCase() + w.slice(1));
export function modelName(id) {
  if (typeof id !== 'string' || !id.trim() || id === '<synthetic>') return null;
  const raw = id.trim();
  const s = baseName(raw).toLowerCase().replace(/\[[^\]]*\]$/, '').replace(/^(?:[a-z]+\.)?anthropic[./]/, '')
    .replace(/@\d+$/, '').replace(/-v\d+(?::\d+)?$/, '').replace(/-(?:20\d{6}|20\d\d-\d\d-\d\d|latest)$/, '');
  let m = /^claude-([a-z]+)-(\d{1,2})(?:[-.](\d{1,2}))?$/.exec(s);
  if (m) return `${word(m[1])} ${m[2]}${m[3] ? '.' + m[3] : ''}`;
  m = /^claude-(\d{1,2})(?:[-.](\d{1,2}))?-([a-z]+)$/.exec(s);
  if (m) return `${word(m[3])} ${m[1]}${m[2] ? '.' + m[2] : ''}`;
  m = /^gpt-(\d[a-z0-9.]*)((?:-[a-z][a-z0-9]*)*)$/.exec(s);
  if (m) return `GPT-${m[1]}${m[2].split('-').filter(Boolean).map(w => ' ' + word(w)).join('')}`;
  return clean(baseName(raw), 80);
}

/** A bare file name that is safe to show, or null. */
export function fileName(path) {
  const b = baseName(path);
  if (!b || b === HOME_NAME || isHome(path)) return null;
  const c = clean(b, 60);
  return c && !c.includes(HIDDEN) ? c : null;
}
