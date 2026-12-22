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
const WORDS = String.raw`(?:pass(?:words?|wd|phrase|code)?|pwd?|pin|secrets?|tokens?|cookie|credentials?|api[ _-]?key|access[ _-]?key|private[ _-]?key|session[ _-]?(?:id|key)|dsn)`;
// "password: hunter2", "API_KEY=abc", "the token is abc 123". The word stays, the value goes.
const NAMED = [
  new RegExp(String.raw`(<([\w-]*${WORDS}[\w-]*)>)[^<]+(?=<\/\2>)`, 'gi'),
  /(\b(?:password|passcode|passphrase|passwd|pwd?)s?:\s+)(?!["'\x60\u201c(])(?:(?![.!?]+(?:\s|$))[^\n,;])+/gi,
  new RegExp(String.raw`(--?(?:[A-Za-z0-9]+[_-])*(?:${WORDS}|auth)(?:[_-][A-Za-z0-9]+)*(?:\s*=\s*|\s+))${VALUE}`, 'gi'),
  new RegExp(String.raw`(\b(?:[A-Za-z0-9]+[_-])*${WORDS}(?:[_-][A-Za-z0-9]+)*["']?\s*(?:=|:)\s*)${VALUE}`, 'gi'),
  /(\b(?:password|passcode|passphrase|pin|secret|token|api[ _-]?key)\s+(?:is|was)\s+)(?:(?![.!?]+(?:\s|$))[^\n,;])+/gi,
  /(\b(?:password|passcode|passphrase|pin|secret|token|api[ _-]?key)\s+(?:[-\u2013]\s+)?)(?=[^\s?!,;]*\d)[^\s?!,;]+/gi,
];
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
const NAME_ONLY = /^(?:[\w.@/+#:~\\-]+|[\p{L}\p{N}][\p{L}\p{N} .,'!?&:-]*)$/u;
/** What stands between two ` marks: a name stays, a command or a piece of code does not. */
function inline(code) {
  const c = code.trim();
  if (/^(?:export\s+)?[A-Za-z_][\w.-]*=\S+$/.test(c)) return c;      // a setting: its value is hidden with the others
  if (maskCommands(c) !== c || commandStart(c)) return 'a command';
  return NAME_ONLY.test(c) ? c : 'some code';
}

/** Text without its blocks of code. A block leaves a mark, so that a message that ends in one is known. */
const BLOCK = '\ue000';
export function withoutBlocks(text) {
  return String(text).replace(/(^|\n)[ \t>]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:\n[ \t>]*\2[`~]*[ \t]*(?=\n|$)|$)/g, `$1${BLOCK}`)
    .replace(/```[\s\S]*?(?:```|$)/g, BLOCK);
}

const VERBS = /^(?:add|use|make|check|remove|support|fix|try|run|pass|set|why|what|when|how|the|does|do|should|can|is|it|implement|document|rename|change|handle|allow|drop|test|show|explain|please|help|let|i|we|a|an|and)$/i;
/** Is a whole line meant for a terminal? Stricter than inside a sentence, where most of these are plain words. */
function commandStart(line) {
  const s = line.replace(/^\s*(?:[$%>\u276f]\s+)+/, '').trim();
  if (/^\.{1,2}[\\/]\S/.test(s) || /^(?:export|set|env)\s+[A-Za-z_]\w*=/.test(s) || /^[A-Z_][A-Z0-9_]*=\S*(?:\s|$)/.test(s)) return true;
  if (/^make\s+[\w:./-]+$/.test(s) || /^(?:ls|cd|pwd|whoami|env)$/.test(s) || /(?:^|\s)(?:&&|\|\|)\s|\$\(/.test(s)) return true;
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

const ADDRESS = /\b(?!file:)[a-z][a-z0-9+.-]*:\/\/([^\s/?#)"'>\]]+)[^\s)"'>\]]*/gi;
export function hideSecrets(text) {
  // A web address keeps its site name. The rest of it can carry a key.
  let s = String(text).replace(ADDRESS, (all, host) => host.split('@').pop().replace(/[?!.,;:]+$/, '') + (/[?!.,;:]+$/.exec(all)?.[0] ?? ''));
  for (const r of SECRETS) s = s.replace(r, HIDDEN);
  for (const r of NAMED) s = s.replace(r, (_, name) => name + HIDDEN);
  return s.replace(EMAIL, HIDDEN).replace(LONG, w => (looksRandom(w) ? HIDDEN : w));
}

const HOME = os.homedir();
const HOME_NAME = baseName(HOME);
/** Is this the folder that holds everything a person has? Known by its shape too, for records from another system. */
export function isHome(path, home = HOME) {
  const p = String(path ?? '').replace(/(?:[\\/]+\.?)+$/, '');
  return !!p && (p === home || /^(?:\/Users\/[^/]+|\/home\/[^/]+|\/root|[A-Za-z]:[\\/]Users[\\/][^\\/]+)$/i.test(p));
}

function shortPath(path) {
  const clean = path.replace(/[\\/]+$/, '');
  if (isHome(clean) || /^~$/.test(clean)) return 'the home folder';
  return baseName(clean) || 'a folder';
}

export function hidePaths(text) {
  let s = String(text);
  if (HOME.length > 3) {
    // The home folder first and as written, since a name in it can hold spaces.
    s = s.split(HOME + '/').join('~/').split(HOME + '\\').join('~\\').split(HOME).join('~');
  }
  return s
    .replace(/\bfile:\/\/\/?\S+/gi, m => shortPath(m.replace(/^file:\/\//i, '')))
    .replace(/(?<![A-Za-z0-9])[A-Za-z]:[\\/][^\s"'`<>|)\],;]*/g, shortPath)
    .replace(/(?:\/Users|\/home|\/Volumes|\/private|\/tmp|\/var|(?<=(?:^|\s)-{1,2}[A-Za-z][\w-]*)~)\/[^\s"'`<>|)\],;?]*[^\s"'`<>|)\],;?.!:]/g, shortPath)
    .replace(/\\\\[^\s"'`<>|)\],;]+/g, shortPath)
    .replace(/(?<![A-Za-z0-9_.~/-])~[\\/][^\s"'`<>|)\],;]*/g, shortPath)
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
function remember(work) {
  const was = new Map();
  return (text, max) => {
    const key = max + ':' + text;
    if (was.has(key)) return was.get(key);
    const out = work(text, max);
    if (was.size >= 400) was.delete(was.keys().next().value);
    was.set(key, out);
    return out;
  };
}

/** One line of safe text, or null. */
export function clean(text, max = 160) {
  if (typeof text !== 'string') return null;
  let s = text.length > READ ? text.slice(0, READ).replace(/\S+$/, '') : text;
  s = hideSecrets(withoutBlocks(s)).split('\n').map(l => (CODE_LINE.test(l) ? 'some code' : l)).join('\n')
    .replace(/`([^`\n]+)`/g, (_, code) => inline(code))
    .replace(/<\/?[A-Za-z][^<>\n]{0,300}>/g, ' ')
    .replace(/!?\[([^\]\n]*)\]\([^)\n]*\)/g, '$1');
  s = maskCommands(s).replace(/\b(I|you|we|please) a command\b/gi, '$1 run a command').replace(/(\bsome code)(?:\s+some code)+/g, '$1');
  for (const r of SETTINGS) s = s.replace(r, (_, name) => name + HIDDEN);
  s = hidePaths(s)
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ue000\ufeff]+/g, ' ')
    .replace(/\*\*|__(?=\S)|(?<=\S)__|`/g, '')
    .replace(/(^|\s)#{1,6}\s+/g, '$1')
    .replace(/\s+/g, ' ').trim();
  s = s.toWellFormed ? s.toWellFormed() : s;
  return s ? cut(s, max) : null;
}

// ---- what a person wrote, without the notes that programs put around it
const NOTE_BLOCKS = /<(system-reminder|ide_[a-z_]+|environment_context|user_instructions|INSTRUCTIONS|local-command-[a-z]+|command-message|command-contents|bash-[a-z]+|task-notification|attached_files?|skill|recommended_plugins|turn_aborted|subagent_notification|user_shell_command)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi;
const AGENT_SENT = /^\s*\[[^\]\n]{0,300}\bagent\b[^\]\n]{0,300}\bsent this message, not the user\.?\]\s*/i;
const HISTORY = /^\s*\[Historical [^\]\n]{0,300}\]\s*/;
const NOT_A_PROMPT = /^\s*(?:Context handoff \(|# AGENTS\.md instructions|This session is being continued from a previous conversation|\[Request interrupted|Caveat: The messages below)/;
const WORKER = /^(?:Act as|You are) (?:the|an?) [\w -]{1,40}sub-?agent\b/i;
const HOUSEKEEPING = /^(?=[^\n]{0,300}\b(?:titles?|names?|commit messages?|summary|descriptions?)\b)(?:Please )?(?:generate|write|create|suggest|summari[sz]e|come up with|you (?:are|generate|write|name|create))\b[^\n]{0,200}\b(?:this|the|following|above|user'?s?)\s+(?:[\w-]+\s+)?(?:conversation|thread|session|chat|transcript|changes|diff|messages?|prompt)\b/i;

/**
 * What an opening message is: { text, byAgent, worker, chore } or null when no person or agent wrote it.
 * byAgent: the record itself says an agent sent it. worker: it starts a sub-agent. chore: its words ask for the title of a conversation or the like.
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
  return { text: own(s.slice(0, 4000)), byAgent, worker: byAgent && WORKER.test(s), chore: HOUSEKEEPING.test(s) };
}

const EMPTY = /\b(?:a command|some code|run|execute|then|and|or|now|please)\b|\[hidden\]|\b[\w.-]+=/gi;
/** A name for a session, or null when it is only a command or a piece of code. */
export const title = remember((text, max = 160) => {
  if (typeof text !== 'string') return null;
  const s = withoutBlocks(text).trim();
  if (commandStart(s.split('\n')[0])) return null;
  const out = clean(s, max);
  return out && /[\p{L}\p{N}]/u.test(out.replace(EMPTY, '')) ? out : null;
});

/** A short title from the first thing that was asked: the first line that says something. */
export const titleFrom = remember(text => {
  for (const l of withoutBlocks(String(text).slice(0, 20000)).split('\n')) {
    const line = title(l.replace(/^\s*(?:[-*>]|\d+[.)])\s+/, ''), READ);
    if (!line || !/[\p{L}\p{N}]{2}/u.test(line)) continue;
    const sentence = /^(.{12,60}?[.!?\u3002\uff01\uff1f])(?:\s|$)/u.exec(line)?.[1];
    return cut((sentence ?? line).replace(/[.\u3002]$/, ''), 60);
  }
  return null;
});

/** The question at the very end of a message, or null when it does not end in one. */
export const endingQuestion = remember(text => {
  if (typeof text !== 'string' || !text.trim()) return null;
  const tail = withoutBlocks(text).slice(-READ).trim();
  if (tail.endsWith(BLOCK)) return null;
  const last = tail.split(/\n\s*\n|\n(?=\s*(?:[-*#>]|\d+[.)])\s)|\ue000/).filter(p => p.trim()).pop() ?? '';
  if (!/[?\uff1f\u061f][\s)\]"'*_`\u201d\u2019\u00bb]*$/.test(last)) return null;
  const line = clean(last.replace(/^\s*(?:[-*>]|\d+[.)])\s+/, ''), READ);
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
