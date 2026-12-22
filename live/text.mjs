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
// "password: hunter2", "API_KEY=abc", "the token is abc123". The word stays, the value goes.
const NAMED = /((?:[A-Za-z0-9]+[_-])*(?:pass(?:word|wd|phrase|code)?|pwd|secret|token|credentials?|api[ _-]?key|access[ _-]?key|private[ _-]?key|auth)(?:[_-][A-Za-z0-9]+)*["']?\s*(?:=|:)\s*|(?:password|passcode|passphrase|secret|token|api[ _-]?key)\s+is\s+)(["']?)[^\s"',;]{3,}\2/gi;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const LONG = /[A-Za-z0-9_+=-]{24,}/g;
const COMMAND = /^(?:\$\s|\.{0,2}\/|(?:sudo|npm|npx|pnpm|yarn|bun|deno|node|python3?|pip3?|uv|git|gh|rm|mv|cp|cd|ls|cat|echo|export|curl|wget|ssh|scp|docker|kubectl|make|cargo|go|brew|apt(?:-get)?|bash|sh|zsh|chmod|chown|kill|open|sed|awk|grep|find|psql|mysql|aws|gcloud|vercel|netlify|wrangler|terraform|ffmpeg|blender)\s)|\s-{1,2}[A-Za-z]|&&|\|\||\s\|\s|\$\(|=\S*\$/;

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
  let s = String(text).replace(ADDRESS, (_, host) => host.split('@').pop());
  for (const r of SECRETS) s = s.replace(r, HIDDEN);
  return s.replace(NAMED, (_, name) => name + HIDDEN).replace(EMAIL, HIDDEN)
    .replace(LONG, w => (looksRandom(w) ? HIDDEN : w));
}

const HOME = os.homedir();
const HOME_NAME = baseName(HOME);
/** Is this the folder that holds everything a person has? Known by its shape too, for records from another system. */
export function isHome(path, home = HOME) {
  const p = String(path ?? '').replace(/[\\/]+$/, '');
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
    .replace(/\\\\[^\s"'`<>|)\],;]+/g, shortPath)
    .replace(/(?<![A-Za-z0-9_.~/-])~[\\/][^\s"'`<>|)\],;]*/g, shortPath)
    .replace(/(?<![A-Za-z0-9_.~/-])\/(?:[^\s"'`<>|)\],;/]+\/)+[^\s"'`<>|)\],;]*/g, shortPath)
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

/** One line of safe text, or null. */
export function clean(text, max = 160) {
  if (typeof text !== 'string') return null;
  let s = text.length > 20000 ? text.slice(0, 20000) : text;
  s = s.replace(/```[\s\S]*?(?:```|$)/g, ' ')
    .replace(/`([^`\n]+)`/g, (_, code) => (COMMAND.test(code) ? 'a command' : code))
    .replace(/<\/?[A-Za-z][^<>\n]{0,300}>/g, ' ')
    .replace(/!?\[([^\]\n]*)\]\([^)\n]*\)/g, '$1');
  s = hidePaths(hideSecrets(s))
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]+/g, ' ')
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
const HOUSEKEEPING = /^(?:Please )?(?:generate|write|create|suggest|summari[sz]e|come up with|you (?:are|generate|write|name|create))\b[^.\n]{0,120}\b(?:titles?|names?|branch names?|commit messages?|summary|pull request descriptions?)\b/i;

/**
 * What an opening message is: { text, byAgent, worker, chore } or null when no person or agent wrote it.
 * byAgent: the record itself says an agent sent it. worker: it starts a sub-agent. chore: a program asks for a title or the like.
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

/** A short title from the first thing that was asked. */
export function titleFrom(text) {
  const all = clean(text, 4000);
  if (!all) return null;
  const lines = String(text).split('\n').map(l => clean(l.replace(/^\s*(?:[-*>]|\d+[.)])\s+/, ''), 4000)).filter(Boolean);
  const first = lines.find(l => /[\p{L}\p{N}]{2}/u.test(l)) ?? all;
  const sentence = /^(.{12,60}?[.!?\u3002\uff01\uff1f])(?:\s|$)/u.exec(first)?.[1];
  return cut((sentence ?? first).replace(/[.\u3002]$/, ''), 60);
}

/** The question at the very end of a message, or null when it does not end in one. */
export function endingQuestion(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  const tail = text.slice(-6000).trim();
  if (/```\s*$/.test(tail)) return null;
  const last = tail.split(/\n\s*\n|\n(?=\s*(?:[-*#>]|\d+[.)])\s)/).filter(p => p.trim()).pop() ?? '';
  if (!/[?\uff1f\u061f][\s)\]"'*_\u201d\u2019\u00bb]*$/.test(last)) return null;
  const line = clean(last.replace(/^\s*(?:[-*>]|\d+[.)])\s+/, ''), 6000);
  if (!line) return null;
  const parts = line.split(/(?<=[.!?\u3002\uff01\uff1f\u061f]["')\]\u201d\u2019]?)\s+/u);
  let q = parts.pop();
  while (parts.length && q.length < 30) q = parts.pop() + ' ' + q;   // "Which one?" says nothing without the line before
  return q.length <= 300 ? q : cut(q, 300);
}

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
