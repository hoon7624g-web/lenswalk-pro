// Pages that a site shows to automated visitors in place of its content. Such a notice is not
// information about the business. Used by the reader in the browser and by the capture API.
const TITLE =
  /^\s*(?:just a moment|access denied|403 forbidden|404 not found|attention required|cloudflare|pardon our interruption|(?:human|security|bot|robot) (?:verification|check)|are you (?:a )?(?:human|robot)|verify(?:ing)? (?:that )?you are|captcha|접근이 (?:제한|차단|거부)|보안 확인|비정상적인 (?:접근|접속))/i;
const NOTICE =
  /made us think (?:that )?you were a bot|verify(?:ing)? (?:that )?you are (?:a )?human|checking (?:if the site connection is secure|your browser before)|unusual traffic from your|request unsuccessful\. incapsula|enable javascript and cookies to continue|자동화된\s?(?:접근|접속|요청|프로그램)[^.]{0,30}(?:차단|제한|감지)|비정상적인\s?(?:접근|접속|트래픽)[^.]{0,30}(?:차단|제한|감지)/i;
// A real page can mention these words. A notice has little else to say.
const SHORT = 2500;

export function isBlockedPage(raw) {
  const s = String(raw || '');
  const head = s.slice(0, 6000);
  const title = head.match(/<title[^>]*>([^<]*)/i)?.[1] ?? head.match(/^Title:\s*(.+)$/m)?.[1] ?? '';
  if (TITLE.test(title)) return true;
  if (!NOTICE.test(s)) return false;
  const text = visibleText(s);
  return text.length < SHORT && NOTICE.test(text);
}

// One pass over the page, however it is written. An element that is never closed ends the text.
function visibleText(s) {
  let out = '';
  let at = 0;
  while (at < s.length && out.length < SHORT * 2) {
    const open = s.indexOf('<', at);
    out += ' ' + s.slice(at, open < 0 ? s.length : open);
    if (open < 0) break;
    const name = /^<(script|style|svg|!--)/i.exec(s.slice(open, open + 8))?.[1].toLowerCase();
    const close = name === '!--' ? '-->' : name ? '</' + name : '>';
    const end = s.indexOf(close, open + 1);
    if (end < 0) break;
    at = end + (name && name !== '!--' ? 0 : close.length);
  }
  return out.replace(/\s+/g, ' ').trim();
}
