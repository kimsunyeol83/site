// content/ 의 내용으로 HTML 페이지를 만든다. 의존 패키지 없음.
// 사용: node build.mjs
// 만들어지는 HTML(index.html, 각 폴더의 index.html)은 직접 고치지 않는다. content/ 를 고치고 다시 실행한다.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
// css·js 주소 뒤에 내용에 따라 바뀌는 꼬리표(?v=...)를 붙인다.
// 파일을 고치면 주소가 달라져서, 방문자의 브라우저가 예전 css·js 를 계속 쓰는 일을 막는다.
const ver = (p) => crypto.createHash('sha1').update(fs.readFileSync(path.join(root, p))).digest('hex').slice(0, 8);
const cssVer = ver('css/style.css');
const jsVer = ver('js/site.js');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, 'content', p), 'utf8'));
const site = read('site.json');
const works = read('works.json');
const dims = read('images.json');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const strip = (h) => h.replace(/<[^>]+>/g, '').trim();

// ---------- 캡션 ----------
// 캡션은 { title, sep, ko, en, inline } 로 적는다. 모두 생략할 수 있다.
//   title  작품 제목. 굵게 나온다. 작가가 쓴 표기 그대로 둔다.
//   sep    제목과 설명 사이 구분. 생략하면 " _ ".
//   ko     한글 설명(재료, 설치 방식, 연도 등).
//   en     영어 설명. inline 이 true 면 같은 줄 괄호 안에, 아니면 다음 줄에 나온다.
// 예전 형식인 문자열도 받는다. 문자열은 HTML 그대로 내보낸다.
function captionHtml(c) {
  if (!c) return '';
  if (typeof c === 'string') return c;
  // 작품 캡션(제목 + 다음 줄 설명): 첫 줄 "제목, 연도", 둘째 줄 재료·크기, 셋째 줄 영문.
  // 설명 끝의 "_ 2026" 같은 연도는 첫 줄로 올린다. 글 자체는 바꾸지 않는다.
  if (c.title && c.ko && !c.inline) {
    const yr = /\s*_\s*((?:19|20)\d{2})\s*$/;
    const m = c.ko.match(yr);
    const ko = m ? c.ko.replace(yr, '') : c.ko;
    const en = c.en ? (m ? c.en.replace(yr, '') : c.en) : '';
    return `<strong>${esc(c.title)}</strong>${m ? `, ${m[1]}` : ''}<span class="cap-line">${esc(ko)}</span>${en ? `<span class="cap-en" lang="en">${esc(en)}</span>` : ''}`;
  }
  let h = c.title ? `<strong>${esc(c.title)}</strong>` : '';
  if (c.ko) h += (c.title ? esc(c.sep || ' _ ') : '') + esc(c.ko);
  if (c.en) h += c.inline ? ` <span lang="en">(${esc(c.en)})</span>` : `<span class="cap-en" lang="en">${esc(c.en)}</span>`;
  return h;
}
// 사진의 대체 글과 영상 틀의 이름에 쓰는, 태그 없는 캡션.
function captionText(c) {
  if (!c) return '';
  if (typeof c === 'string') return strip(c.replace(/<br>/g, ' '));
  return [c.title, c.ko].filter(Boolean).join(c.sep || ' _ ') + (c.en ? ` (${c.en})` : '');
}

function page({ title, description, pathName, body, bodyClass = '' }) {
  const full = title ? `${title} — ${site.title}` : site.title;
  const nav = site.nav
    .map((n) => {
      const on = n.match.some((m) => (m === '/' ? pathName === '/' : pathName.startsWith(m)));
      return `<a href="${n.href}"${on ? ' aria-current="page"' : ''}>${esc(n.label)}</a>`;
    })
    .join('\n        ');
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(full)}</title>
  <meta name="description" content="${esc(description || site.description)}">
  <meta property="og:title" content="${esc(full)}">
  <meta property="og:description" content="${esc(description || site.description)}">
  <meta property="og:type" content="website">
  <link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
  <link rel="stylesheet" href="/css/style.css?v=${cssVer}">
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ''}>
  <header class="site-header">
    <a class="site-name" href="/">${esc(site.nameKo)} <span>${esc(site.nameEn)}</span></a>
    <nav class="site-nav" aria-label="메뉴">
        ${nav}
    </nav>
  </header>
  <main>
${body}
  </main>
  <footer class="site-footer">
    <a href="${esc(site.instagram.href)}" target="_blank" rel="noopener">${esc(site.instagram.label)}</a>
  </footer>
  <script src="/js/site.js?v=${jsVer}" defer></script>
</body>
</html>
`;
}

// 만들어진 HTML 안의 "/..." 주소를 그 페이지 기준 상대 주소("../...")로 바꾼다.
// 이렇게 해 두면 도메인 바로 아래(kimsunyoul.com/)에서도, 하위 주소(...github.io/site/)에서도 똑같이 열린다.
// 주의: 상대 주소는 페이지 주소가 "/"로 끝나야 맞는다(/text/). GitHub Pages는 /text 를 /text/ 로 자동으로 넘겨 준다.
function relativize(html, pathName) {
  const depth = pathName.split('/').filter(Boolean).length;
  const up = depth === 0 ? './' : '../'.repeat(depth);
  const fix = (u) => (u.startsWith('/') && !u.startsWith('//') ? up + u.slice(1) : u);
  return html
    .replace(/(\s(?:href|src|data-full))="([^"]*)"/g, (m, attr, url) => `${attr}="${fix(url)}"`)
    .replace(/(\ssrcset)="([^"]*)"/g, (m, attr, list) => {
      const items = list.split(',').map((part) => {
        const [u, ...rest] = part.trim().split(/\s+/);
        return [fix(u), ...rest].join(' ');
      });
      return `${attr}="${items.join(', ')}"`;
    });
}

function write(pathName, html) {
  const file = path.join(root, pathName.replace(/^\//, ''), 'index.html');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, relativize(html, pathName));
}

// ---------- 이미지 ----------
function img(id, { sizes, alt = '', eager = false }) {
  const d = dims[id];
  if (!d) throw new Error(`images.json 에 ${id} 가 없습니다. node tools/images.mjs 를 먼저 실행하세요.`);
  const big = `/img/work/${id}-1600.webp`;
  const small = `/img/work/${id}-800.webp`;
  const srcset = d.w > 800 ? ` srcset="${small} 800w, ${big} ${d.w}w" sizes="${sizes}"` : '';
  return `<img src="${big}"${srcset} width="${d.w}" height="${d.h}" alt="${esc(alt)}"${eager ? '' : ' loading="lazy"'} decoding="async" data-full="${big}">`;
}
const figure = (m, sizes, extra = '') => {
  const d = dims[m.img];
  const alt = captionText(m.caption);
  let inner = img(m.img, { sizes, alt });
  if (m.link) inner = `<a href="${esc(m.link)}" target="_blank" rel="noopener">${inner}</a>`;
  const style = extra === 'row' && d ? ` style="flex:${(d.w / d.h).toFixed(4)}"` : '';
  // narrow: 세로 사진·문서 한 장을 가운데에 좁게(잘리지 않음)
  return `<figure class="fig${m.link ? ' fig--link' : ''}${m.narrow ? ' fig--narrow' : ''}"${style}>${inner}${m.caption ? `<figcaption>${captionHtml(m.caption)}</figcaption>` : ''}</figure>`;
};

function modules(mods) {
  return mods
    .map((m) => {
      if (m.type === 'image') return figure(m, '(min-width: 1180px) 1100px, 94vw');
      if (m.type === 'row')
        return `<div class="row">${m.items
          .map((it) => (it.type === 'image' ? figure(it, '(min-width: 1180px) 550px, (min-width: 640px) 47vw, 94vw', 'row') : modules([it])))
          .join('')}</div>`;
      if (m.type === 'grid')
        return `<figure class="fig"><div class="grid">${m.imgs.map((id) => img(id, { sizes: '(min-width: 1180px) 360px, (min-width: 640px) 31vw, 47vw' })).join('')}</div>${
          m.caption ? `<figcaption>${captionHtml(m.caption)}</figcaption>` : ''
        }</figure>`;
      if (m.type === 'video')
        return `<figure class="fig fig--video"><div class="video" style="aspect-ratio:100/${m.ratio}"><iframe src="${esc(m.src)}" title="${esc(
          captionText(m.caption) || '영상'
        )}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>${m.caption ? `<figcaption>${captionHtml(m.caption)}</figcaption>` : ''}</figure>`;
      if (m.type === 'text') return `<div class="prose">\n${m.html}\n</div>`;
      return '';
    })
    .join('\n');
}

// ---------- Work 목록 ----------
// 연도는 전시 제목 옆 괄호 안에 붙인다. 제목 끝 괄호 안에 이미 그 연도가 있으면(예: "(Since 2014)") 덧붙이지 않는다.
function titleWithYear(w) {
  const t = esc(w.title);
  if (!w.year) return t;
  const y = String(w.year).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (new RegExp('\\([^)]*' + y + '[^)]*\\)\\s*$').test(w.title)) return t;
  return `${t} <span class="yr">(${esc(w.year)})</span>`;
}

function worksPage(pathName) {
  // 최근 연도가 먼저. 같은 연도 안에서는 works.json 에 적힌 순서대로.
  const list = works
    .map((w, i) => ({ w, i }))
    .sort((a, b) => parseInt(b.w.year) - parseInt(a.w.year) || a.i - b.i)
    .map((x) => x.w);
  // 한 화면에 전시 하나. 전시 제목이 위, 표지가 아래. 표지 크기는 css 의 .works 에서 정한다.
  // 표지의 어느 부분을 가운데 둘지는 works.json 의 focus(예: "50% 40%")로 바꿀 수 있다. 없으면 가운데.
  const body = `    <div class="works">
${list
  .map((w, i) => {
    const d = dims[`cover/${w.slug}`];
    const small = `/img/cover/${w.slug}.webp`;
    const big = `/img/cover/${w.slug}-2400.webp`;
    const focus = w.focus ? ` style="object-position:${esc(w.focus)}"` : '';
    const cover = d
      ? `<img src="${big}" srcset="${small} 1200w, ${big} ${d.w}w" sizes="(max-width: 640px) 100vw, min(1600px, 92vw)" width="${d.w}" height="${d.h}" alt=""${focus}${
          i === 0 ? ' fetchpriority="high"' : ' loading="lazy"'
        } decoding="async">`
      : '<span class="card__empty"></span>';
    // 표지 틀은 모두 같은 크기다(서부전선 표지 비율, css 의 --cover-ratio). 비율이 다른 사진은 가운데를 기준으로 잘린다.
    return `      <a class="card" href="/${w.slug}/">
        <span class="card__title">${titleWithYear(w)}</span>
        <span class="card__img">${cover}</span>
      </a>`;
  })
  .join('\n')}
    </div>`;
  write(pathName, page({ title: pathName === '/' ? '' : 'Work', pathName, body, bodyClass: 'page-works' }));
}
worksPage('/');
worksPage('/work/');

// ---------- 작업 페이지 ----------
for (const w of works) {
  const data = read(`work/${w.slug}.json`);
  const body = `    <article class="work">
      <header class="work__head">
        <h1>${titleWithYear(w)}</h1>
      </header>
${modules(data.modules)}
    </article>`;
  write(`/${w.slug}/`, page({ title: w.title, pathName: `/${w.slug}/`, body }));
}

// ---------- TEXT ----------
{
  const { essays } = read('text.json');
  const meta = essays.map((e, i) => {
    const titles = [];
    let author = '';
    for (const l of e.html.split('\n')) {
      const c = l.match(/^<p class="(?:gap )?c">([\s\S]*)<\/p>$/);
      const r = l.match(/^<p class="(?:gap )?r">([\s\S]*)<\/p>$/);
      if (c) titles.push(strip(c[1]));
      else if (r) {
        author = strip(r[1]);
        break;
      } else break;
    }
    return { id: `text-${i + 1}`, titles, author, headLines: titles.length + (author ? 1 : 0) };
  });
  // 글 머리말: 목록과 같은 양식으로 한 줄에 제목 왼쪽, 필자 오른쪽. 둘째 제목 줄이 있으면 그 아래 작게.
  const essayHtml = (e, m) => {
    const lines = e.html.split('\n');
    const raw = lines.slice(0, m.headLines);
    const inner = (l) => l.replace(/^<p[^>]*>([\s\S]*)<\/p>$/, '$1').replace(/^<strong>([\s\S]*)<\/strong>$/, '$1');
    const titleLines = raw.filter((l) => /class="(?:gap )?c"/.test(l)).map(inner);
    const authorLine = raw.find((l) => /class="(?:gap )?r"/.test(l));
    const head = `<header class="essay__head"><div class="essay__headrow"><h2 class="essay__title">${titleLines[0]}</h2>${
      authorLine ? `<span class="essay__author">${inner(authorLine)}</span>` : ''
    }</div>${titleLines.slice(1).map((t) => `<p class="essay__sub">${t}</p>`).join('')}</header>`;
    return [head, ...lines.slice(m.headLines)].join('\n');
  };
  // 목록의 항목을 누르면 주소 끝에 #text-N 이 붙고, 그 글만 보인다(css 의 .essay:target).
  // 글 끝의 "목록으로"는 #texts 로 가서 글을 닫고 목록으로 돌아간다.
  const body = `    <div class="texts" id="texts">
      <ol class="texts__index">
${meta
  .map(
    // 목록은 한 줄 양식으로 맞춘다: 첫 제목 줄(전시서문은 "<전시명> 전시서문 (연도)", 비평은 "글 제목 (연도)") + 필자 이름.
    // 둘째 제목 줄과 필자의 소속·직함 괄호는 글을 열었을 때만 보인다.
    (m) => `        <li><a href="#${m.id}"><span class="texts__title">${m.titles[0]}</span><span class="texts__author">${m.author.replace(/\s*\(.*\)\s*$/, '')}</span></a></li>`
  )
  .join('\n')}
      </ol>
${essays.map((e, i) => `      <article class="prose essay" id="${meta[i].id}">\n${essayHtml(e, meta[i])}\n<p class="essay__back"><a href="#texts">목록으로</a></p>\n      </article>`).join('\n')}
    </div>`;
  write('/text/', page({ title: 'Text', pathName: '/text/', body }));
}

// ---------- INFO (CV) ----------
{
  const { blocks } = read('cv.json');
  const body = `    <div class="cv">
${blocks.map((b, i) => `      <section class="prose cv__col"${i === 1 ? ' lang="en"' : ''}>\n${b.html}\n      </section>`).join('\n')}
    </div>`;
  write('/cv/', page({ title: 'Info', pathName: '/cv/', body }));
}

// ---------- Contact ----------
{
  const { blocks } = read('contact.json');
  const body = `    <div class="contact prose">
${blocks.map((b) => b.html).join('\n')}
    </div>`;
  write('/contact/', page({ title: 'Contact', pathName: '/contact/', body }));
}

console.log(`만들었습니다: 홈, work, 작업 ${works.length}개, text, cv, contact`);
