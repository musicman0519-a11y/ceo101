/* =========================================================
   오너 클래스 앱
   - 해시 라우팅 (#/about, #/apply, #/apply/1, #/apply/1/form, #/stories ...)
   - 화면은 문자열 템플릿으로 그리고, 상호작용은 data-action 으로 묶어요.
   ========================================================= */

(function () {
  'use strict';

  /* ---------- 유틸 ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function icon(name, cls = '') {
    return `<i data-lucide="${name}" class="${cls}" aria-hidden="true"></i>`;
  }
  function fmtDate(iso) {
    const [y, m, d] = iso.split('-');
    return `${y}.${m}.${d}`;
  }
  function fmtDateTime(iso) {
    const d = new Date(iso);
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  function formatPhone(v) {
    const n = String(v).replace(/\D/g, '').slice(0, 11);
    if (n.length < 4) return n;
    if (n.length < 8) return n.slice(0, 3) + '-' + n.slice(3);
    if (n.length < 11) return n.slice(0, 3) + '-' + n.slice(3, 6) + '-' + n.slice(6);
    return n.slice(0, 3) + '-' + n.slice(3, 7) + '-' + n.slice(7);
  }
  function isValidPhone(v) {
    return /^01[016789]-\d{3,4}-\d{4}$/.test(v);
  }
  function uid() {
    return 'A' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
  }
  function speakerById(id) { return SPEAKERS.find(s => s.id === Number(id)); }
  function eventById(id) { return EVENTS.find(e => e.id === Number(id)); }
  function storyOf(id) { return SPEAKER_STORIES.find(st => st.id === Number(id)); }
  function firstSentence(text) {
    const m = String(text || '').match(/^.*?[.!?](?=\s|$)/);
    return m ? m[0] : String(text || '');
  }
  /** 성장이야기 전체 목록: 브랜드 스토리(고정) + 강사 이야기 5편 + data.js 의 글 */
  function allStories() {
    const brand = {
      slug: 'brand', type: 'brand', typeLabel: '브랜드 스토리', series: '우리 이야기', speakerId: null, pinned: true,
      title: BRAND.storyTitle, date: '2026-12-14', summary: BRAND.summary.join(' '), body: BRAND.story
    };
    const sps = SPEAKER_STORIES.map(st => ({
      slug: `story${st.id}`, type: 'speaker', typeLabel: '강사 이야기', series: `${st.field} · ${st.name}`, speakerId: st.id, order: st.order,
      title: st.quote, date: '2026-12-14', summary: firstSentence(st.struggle), story: st
    }));
    return [brand, ...sps, ...STORIES];
  }
  /** 구글 폼의 강사 선택 칸 이름 (폼은 분야명으로 고름, 박종운 = '사진') */
  const GFORM_FIELD = { 5: '세무', 4: '노무', 3: '마케팅', 2: '사진', 1: '청소' };
  /** 성장이야기 썸네일: stories.js 의 STORY_THUMBS[slug] → { src, alt } (없으면 null) */
  function thumbOf(slug) {
    return (typeof STORY_THUMBS !== 'undefined' && STORY_THUMBS[slug]) || null;
  }
  function sortedStories(list) {
    return [...list].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.date.localeCompare(a.date) || (a.order || 99) - (b.order || 99));
  }
  function storyBySlug(slug) { return allStories().find(s => s.slug === slug); }
  /** 강사 이야기 본문 3칸. 값이 null 인 칸은 숨겨요. */
  function storyBlocks(st) {
    if (!st) return '';
    return STORY_SECTIONS.map(sec => {
      const v = st[sec.key];
      if (!v) return '';
      let inner = '';
      if (typeof v === 'string') inner = `<p>${esc(v)}</p>`;
      else if (Array.isArray(v)) inner = v.map(t => `<p>${esc(t)}</p>`).join('');
      else inner = `<p>${esc(v.text)}</p>${v.list && v.list.length ? `<ol>${v.list.map(t => `<li>${esc(t)}</li>`).join('')}</ol>` : ''}`;
      return `<section class="story-block"><h3>${esc(sec.label)}</h3>${inner}</section>`;
    }).join('');
  }
  function quoteBlock(text, cls = '') {
    return `<blockquote class="quote ${cls}"><p>“${esc(text)}”</p></blockquote>`;
  }
  /** 페이지별 og 태그 */
  function setMeta(m) {
    const set = (id, v) => { const el = document.getElementById(id); if (el && v) el.setAttribute('content', v); };
    set('ogTitle', m.title); set('twTitle', m.title);
    set('ogDesc', m.desc); set('twDesc', m.desc); set('metaDesc', m.desc);
    set('ogImage', m.image); set('twImage', m.image);
    set('ogUrl', siteUrl(location.hash));
    const ld = document.getElementById('ldJson');
    if (ld) ld.textContent = JSON.stringify(m.ld || { '@context': 'https://schema.org', '@type': 'Organization', name: SITE.name, url: siteUrl('') });
  }
  function initReveal(root) {
    const els = $$('.reveal', root);
    if (!els.length) return;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('in')); return; }
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { threshold: 0.12 });
    els.forEach(e => io.observe(e));
    // 안전장치: 관찰이 늦거나 실패해도 2초 뒤에는 전부 보이게
    setTimeout(() => els.forEach(e => { if (!e.classList.contains('in')) { e.classList.add('in'); io.unobserve(e); } }), 2000);
  }
  function storyType(key) { return STORY_TYPES.find(t => t.key === key); }
  function noticeBySlug(slug) { return NOTICES.find(n => n.slug === slug); }
  /** 고정 글 먼저, 그다음 최신순 */
  function sortedNotices(list = NOTICES) {
    return [...list].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.date.localeCompare(a.date));
  }
  function siteUrl(hash) {
    return location.origin + location.pathname + (hash || '');
  }

  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      document.body.removeChild(ta);
      return ok;
    }
  }

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  /* ---------- 정원 · 상태 계산 ---------- */
  async function getCounts(eventId) {
    const list = await Storage.listApplications(eventId);
    const applied = list.filter(r => r.status === 'applied');
    const bySpeaker = {};
    SPEAKERS.forEach(s => { bySpeaker[s.id] = 0; });
    applied.forEach(r => (r.speakers || []).forEach(id => { bySpeaker[id] = (bySpeaker[id] || 0) + 1; }));
    return {
      applied: applied.length,
      waitlist: list.filter(r => r.status === 'waitlist').length,
      bySpeaker,
      phones: list.map(r => r.phone)
    };
  }

  function daysUntil(iso) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const target = new Date(iso + 'T00:00:00');
    return Math.round((target - today) / 86400000);
  }

  // open: 모집중 / closing: 마감임박 / full: 정원 마감(대기 신청) / closed: 신청 마감
  function eventStatus(ev, counts) {
    const d = daysUntil(ev.deadline);
    if (d < 0) return 'closed';
    if (USE_GFORM) {
      // 구글 폼으로 받는 동안은 사이트가 신청 수를 모르므로 data.js 의 스위치로만 정원 마감을 표시해요
      if (SITE.applyForm.full) return 'full';
      return d <= 3 ? 'closing' : 'open';
    }
    const left = ev.capacity - counts.applied;
    if (left <= 0) return 'full';
    if (left <= 3 || d <= 3) return 'closing';
    return 'open';
  }
  const STATUS_LABEL = { open: '모집중', closing: '마감임박', full: '마감', closed: '마감' };
  function statusBadge(status, extraCls = '') {
    return `<span class="badge badge-${status} ${extraCls}">${STATUS_LABEL[status]}</span>`;
  }
  function seatsLeft(ev, counts) { return Math.max(0, ev.capacity - counts.applied); }

  // 구글 폼 접수 (data.js SITE.applyForm.url). 켜져 있으면 "신청하기" 버튼이 모두 구글 폼을 새 탭으로 열어요.
  const GFORM = (typeof SITE !== 'undefined' && SITE.applyForm && SITE.applyForm.url) ? String(SITE.applyForm.url).trim() : '';
  const USE_GFORM = !!GFORM;
  /** 잔여석 문구. 구글 폼 접수 중에는 신청 수를 모르기 때문에 "선착순 N명"으로 보여요. */
  function seatsText(ev, counts, withTotal) {
    if (USE_GFORM) return `선착순 <b>${ev.capacity}명</b> · 입금 순 확정`;
    const left = seatsLeft(ev, counts);
    return withTotal ? `남은 자리 <b>${left}석</b> / ${ev.capacity}석` : `남은 자리 <b>${left}석</b>`;
  }
  /** a 태그를 구글 폼으로 가는 외부 링크로 바꿔요. */
  function linkToGform(a) {
    a.setAttribute('href', GFORM);
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener');
  }

  /* ---------- 공통 컴포넌트 ---------- */
  function photoBox(sp, cls = '') {
    return `
      <div class="photo ${cls}">
        <span class="ph">${icon('image')}<span>${esc(sp.name)}</span></span>
        <img src="${sp.photo}" alt="${esc(sp.name)} ${esc(sp.title)} 사진" loading="lazy" onerror="this.remove()">
      </div>`;
  }

  function eventCard(ev, counts) {
    const status = eventStatus(ev, counts);
    const left = seatsLeft(ev, counts);
    const pct = Math.min(100, Math.round((counts.applied / ev.capacity) * 100));
    let seatText;
    if (status === 'closed') seatText = '신청이 마감됐어요';
    else if (status === 'full') seatText = `정원 ${ev.capacity}명이 모두 찼어요 · <b>대기 신청</b> 접수 중`;
    else seatText = seatsText(ev, counts, true);
    const cta = status === 'closed'
      ? `<a class="btn btn-outline" href="#/apply/${ev.id}">상세 보기</a>`
      : `<a class="btn btn-primary" href="#/apply/${ev.id}/form">${status === 'full' ? '대기 신청하기' : '신청하기'}</a>`;
    return `
      <article class="card event-card">
        <div class="event-card-top">
          ${statusBadge(status, 'badge-lg')}
          <span class="badge badge-outline">${esc(ev.audience)}</span>
        </div>
        <div>
          <h3 class="event-card-title"><a href="#/apply/${ev.id}" class="text-navy">${esc(ev.title)}</a></h3>
          <p class="event-card-sub">${esc(ev.subtitle)}</p>
        </div>
        <ul class="event-meta">
          <li>${icon('calendar')}<b>일시</b><span>${esc(ev.dateText)} ${esc(ev.timeText)}</span></li>
          <li>${icon('map-pin')}<b>장소</b><span>${esc(ev.place)}</span></li>
          <li>${icon('banknote')}<b>참가비</b><span>${esc(ev.feeText)}</span></li>
          <li>${icon('clock')}<b>신청 마감</b><span>${esc(ev.deadlineText)}</span></li>
        </ul>
        <div>
          ${USE_GFORM ? '' : `<div class="seat-bar" aria-hidden="true"><span style="width:${pct}%"></span></div>`}
          <p class="seat-note mt-8">${seatText}</p>
        </div>
        <div class="event-card-foot">
          <a href="#/apply/${ev.id}" class="btn btn-ghost">강연 상세 ${icon('chevron-right')}</a>
          ${cta}
        </div>
      </article>`;
  }

  function notifyCard() {
    return `
      <article class="card card-light notify-card">
        <div class="icon-circle icon-circle-white">${icon('bell')}</div>
        <h3>${esc(NEXT_ROUND.title)} 알림 받기</h3>
        <p>${esc(NEXT_ROUND.desc)}</p>
        <form class="notify-form" data-form="notify" novalidate>
          <div>
            <label class="sr-only" for="notifyName">이름 (선택)</label>
            <input class="input" id="notifyName" name="name" type="text" placeholder="이름 (선택)" autocomplete="name">
          </div>
          <div>
            <label class="sr-only" for="notifyPhone">휴대폰 번호</label>
            <input class="input" id="notifyPhone" name="phone" type="tel" inputmode="numeric" placeholder="휴대폰 번호 (010-0000-0000)" autocomplete="tel" required aria-describedby="notifyPhoneErr">
            <p class="error" id="notifyPhoneErr">${icon('circle-alert')}휴대폰 번호를 확인해 주세요</p>
          </div>
          <label class="consent-inline" style="display:flex;gap:8px;align-items:flex-start;font-size:14px;color:var(--navy)">
            <input type="checkbox" name="agree" required style="width:20px;height:20px;accent-color:var(--blue);flex-shrink:0;margin-top:2px">
            <span>다음 회차 안내 문자를 받는 데 동의해요. 휴대폰 번호는 안내 용도로만 쓰고, 문자 회신으로 언제든 거부할 수 있어요.</span>
          </label>
          <button class="btn btn-navy" type="submit">알림 신청</button>
        </form>
      </article>`;
  }

  function speakerCard(sp) {
    return `
      <a class="card speaker-card" href="#/speakers/${sp.id}" aria-label="${esc(sp.name)} ${esc(sp.field)} 강사 상세 보기">
        ${photoBox(sp)}
        <div class="body">
          <span class="field">${sp.num} ${esc(sp.field)}</span>
          <span class="name">${esc(sp.name)}</span>
          <span class="title">${esc(sp.title)}</span>
          ${quoteBlock(storyOf(sp.id).quote, 'quote-sm')}
          <span class="go">강사 소개 ${icon('arrow-right')}</span>
        </div>
      </a>`;
  }

  function storyCard(story) {
    const sp = speakerById(story.speakerId);
    const navy = story.type === 'brand' || story.speakerId % 2 === 0;
    const th = thumbOf(story.slug);
    return `
      <a class="card story-card ${story.pinned ? 'story-card-pinned' : ''}" href="#/stories/${story.slug}">
        <div class="story-thumb ${navy ? 'story-thumb-navy' : ''} ${th ? 'story-thumb-photo' : ''}">
          ${th ? `<img src="${th.src}" alt="${esc(th.alt)}" loading="lazy" decoding="async" onerror="this.parentNode.classList.remove('story-thumb-photo');this.remove()">` : ''}
          <span class="big" aria-hidden="true">${story.type === 'brand' ? '101' : sp ? sp.num : '·'}</span>
          <span class="icon-circle" aria-hidden="true">${icon(story.type === 'brand' ? 'users' : sp ? sp.icon : 'file-text')}</span>
        </div>
        <div class="body">
          <div class="meta">
            <span class="badge badge-soft">${esc(story.typeLabel)}</span>
            <span class="date">${fmtDate(story.date)}</span>
          </div>
          <h3>${esc(story.title)}</h3>
          <p class="summary">${esc(story.summary)}</p>
          <span class="by">${sp ? `${esc(sp.name)} · ${esc(sp.fieldShort)}` : '오너 클래스 운영진'}</span>
        </div>
      </a>`;
  }

  function faqList(items) {
    return `
      <div class="faq-list">
        ${items.map((f, i) => `
          <details class="faq-item" ${i === 0 ? 'open' : ''}>
            <summary><span class="q" aria-hidden="true">Q</span><span>${esc(f.q)}</span>${icon('chevron-down', 'chev')}</summary>
            <div class="a">${esc(f.a)}</div>
          </details>`).join('')}
      </div>`;
  }

  function breadcrumb(items) {
    return `
      <nav class="breadcrumb" aria-label="현재 위치">
        ${items.map((it, i) => {
          const last = i === items.length - 1;
          const sep = i > 0 ? icon('chevron-right') : '';
          return last ? `${sep}<span aria-current="page">${esc(it.label)}</span>` : `${sep}<a href="${it.href}">${esc(it.label)}</a>`;
        }).join('')}
      </nav>`;
  }

  function ctaBand(ev, counts, title, desc) {
    const status = eventStatus(ev, counts);
    const closed = status === 'closed';
    return `
      <div class="cta-band">
        <div>
          <h3>${esc(title)}</h3>
          <p>${esc(desc)}</p>
        </div>
        ${closed
          ? `<a class="btn btn-white" href="#/apply">다음 회차 알림 받기</a>`
          : `<a class="btn btn-white btn-lg" href="#/apply/${ev.id}/form">${status === 'full' ? '1회 대기 신청하기' : '1회 신청하기'}</a>`}
      </div>`;
  }

  /* ---------- 페이지: 메인 ---------- */
  function homeNotice() {
    const list = sortedNotices().slice(0, 3);
    if (!list.length) return '';
    return `
      <section class="section home-notice" style="padding-top:0;padding-bottom:0" aria-labelledby="noticeTitle">
        <div class="container">
          <div class="card">
            <div class="head">
              <h2 id="noticeTitle">${icon('megaphone')} 공지사항</h2>
              <a class="more" href="#/notices">전체 보기 ${icon('chevron-right')}</a>
            </div>
            <ul>
              ${list.map(n => `
                <li><a href="#/notices/${n.slug}">
                  <span class="badge ${n.pinned ? 'badge-navy' : 'badge-soft'}">${esc(n.pinned ? '필독' : n.typeLabel)}</span>
                  <span class="t">${esc(n.title)}</span>
                  <span class="d">${fmtDate(n.date)}</span>
                </a></li>`).join('')}
            </ul>
          </div>
        </div>
      </section>`;
  }

  async function pageHome() {
    const ev = EVENTS[0];
    const counts = await getCounts(ev.id);
    const status = eventStatus(ev, counts);
    const latest = sortedStories(allStories()).slice(0, 3);
    const flow = [
      { n: '01', icon: 'store', title: '오픈 준비', desc: '위생 기준과 첫 사진을 미리 갖춰요', who: ['청소', '콘텐츠'] },
      { n: '02', icon: 'users', title: '첫 손님', desc: '플레이스와 SNS로 찾아오게 해요', who: ['마케팅'] },
      { n: '03', icon: 'user-plus', title: '첫 직원', desc: '계약서와 수당을 알고 뽑아요', who: ['노무'] },
      { n: '04', icon: 'file-check', title: '첫 신고', desc: '사업자등록부터 부가세까지 날짜를 챙겨요', who: ['세무'] }
    ];
    const formOf = { 5: '창업 첫해 세무 일정표', 4: '첫 사업주 근로계약서 양식', 3: '플레이스 세팅 체크리스트', 2: '스마트폰 촬영 가이드', 1: '매장 위생 점검 체크리스트' };
    const topics = SPEAKERS.map(sp => ({ sp, desc: formOf[sp.id] }));
    const sloganLines = BRAND.mainSlogan.split(/(?<=\.)\s+/);

    return `
      <section class="hero" aria-labelledby="heroTitle">
        <div class="container hero-inner">
          <div class="hero-copy">
            <span class="badge badge-navy badge-lg">${esc(ev.audience)}</span>
            <h1 class="hero-title" id="heroTitle">사장님이 되면<br>바로 부딪히는 <span class="num">5가지</span></h1>
            <p class="hero-sub"><strong>미리 알고 시작하세요.</strong> 전문가 5인이 오픈 준비부터 첫 신고까지 알려 드립니다.</p>
            <div class="hero-stats" role="list" aria-label="강연 요약">
              <div class="hero-stat" role="listitem"><div class="k">참가비</div><div class="v">1만 원</div><div class="d">노쇼 방지 · 경품 추첨까지</div></div>
              <div class="hero-stat" role="listitem"><div class="k">강사 테이블 상담</div><div class="v">15분 <span class="x">×</span> 3</div><div class="d">고르신 강사 3명과</div></div>
              <div class="hero-stat hero-stat-accent" role="listitem"><div class="k">정원</div><div class="v">15명 내외</div><div class="d">소규모로 깊게</div></div>
            </div>
            <div class="hero-actions">
              <a class="btn btn-primary btn-lg" href="#/apply/${ev.id}/form">${status === 'full' ? '1회 대기 신청하기' : '1회 신청하기'}</a>
              <a class="btn btn-outline btn-lg" href="#/apply/${ev.id}">강연 자세히 보기</a>
            </div>
            <p class="hero-note">${esc(ev.dateText)} ${esc(ev.timeText)} · ${esc(ev.place)} · 신청 마감 ${esc(ev.deadlineText)}</p>
          </div>
          <div class="hero-visual" aria-hidden="true">
            <div class="hero-shape"></div>
            <div class="hero-ring"></div>
            <div class="stamp">
              <span class="s1">참가비 1만 원</span>
              <span class="s2">오너 클래스<br>1회</span>
              <span class="s3">${esc(ev.dateShort)}</span>
            </div>
          </div>
        </div>
      </section>

      <section class="section home-story" aria-labelledby="sloganTitle">
        <div class="container home-story-inner">
          <div>
            <span class="eyebrow">우리 이야기</span>
            <h2 class="home-slogan" id="sloganTitle">${sloganLines.map(l => esc(l)).join('<br>')}</h2>
          </div>
          <div>
            <p class="home-summary">${BRAND.summary.map(l => `<span>${esc(l)}</span>`).join('')}</p>
            <a class="btn btn-outline" href="#/about/what">우리 이야기 보기 ${icon('arrow-right')}</a>
          </div>
        </div>
      </section>

      ${homeNotice()}

      <section class="section" aria-labelledby="recruitTitle">
        <div class="container">
          <div class="section-head section-head-row">
            <div>
              <span class="eyebrow">교육신청</span>
              <h2 class="section-title" id="recruitTitle">모집 중인 교육</h2>
            </div>
            <a class="more" href="#/apply">교육 전체 보기 ${icon('chevron-right')}</a>
          </div>
          <div class="grid event-grid">
            ${eventCard(ev, counts)}
            ${notifyCard()}
          </div>
        </div>
      </section>

      <section class="section section-surface" aria-labelledby="flowTitle">
        <div class="container">
          <div class="section-head">
            <span class="eyebrow">이렇게 이어져요</span>
            <h2 class="section-title" id="flowTitle">오픈 준비 → 첫 손님 → 첫 직원 → 첫 신고, <span class="text-blue">5인이 한 번에</span></h2>
            <p class="section-desc">사장님이 되고 처음 1년 동안 순서대로 만나는 고비예요. 단계마다 담당 전문가가 있어요.</p>
          </div>
          <ol class="flow" aria-label="창업 4단계 흐름">
            ${flow.map((f, i) => `
              <li class="flow-step">
                <span class="n">${f.n}</span>
                <span class="icon-circle icon-circle-navy">${icon(f.icon)}</span>
                <h3>${esc(f.title)}</h3>
                <p>${esc(f.desc)}</p>
                <span class="who">${f.who.map(w => `<span class="badge badge-soft">${esc(w)}</span>`).join('')}</span>
              </li>
              ${i < flow.length - 1 ? `<li class="flow-arrow" aria-hidden="true">${icon('arrow-right')}</li>` : ''}
            `).join('')}
          </ol>
        </div>
      </section>

      <section class="section" aria-labelledby="topicTitle">
        <div class="container">
          <div class="section-head">
            <span class="eyebrow">5가지 주제</span>
            <h2 class="section-title" id="topicTitle">주제 바로가기</h2>
            <p class="section-desc">주제를 누르면 담당 강사와 강연 내용을 자세히 볼 수 있어요.</p>
          </div>
          <div class="topic-grid">
            ${topics.map(t => `
              <a class="card topic-card" href="#/speakers/${t.sp.id}">
                <span class="icon-circle">${icon(t.sp.icon)}</span>
                <span>
                  <span class="label">${t.sp.num} ${esc(t.sp.fieldShort)} · ${esc(t.sp.name)}</span>
                  <h3>${esc(t.sp.topic)}</h3>
                  <p>${esc(t.desc)}</p>
                </span>
                <span class="go">${icon('chevron-right')}</span>
              </a>`).join('')}
            <a class="card topic-card topic-card-accent" href="#/apply/${ev.id}/form">
              <span class="icon-circle">${icon('message-circle')}</span>
              <span>
                <span class="label">신청할 때</span>
                <h3>사전 질문 받습니다</h3>
                <p>현장에서 바로 답변해요</p>
              </span>
              <span class="go">${icon('chevron-right')}</span>
            </a>
          </div>
        </div>
      </section>

      <section class="section section-light" aria-labelledby="speakerTitle">
        <div class="container">
          <div class="section-head section-head-row">
            <div>
              <span class="eyebrow">강사진</span>
              <h2 class="section-title" id="speakerTitle">현업 전문가 5인</h2>
              <p class="section-desc">강연은 짧게, 상담은 길게. 고르신 강사 3명과 15분씩 직접 이야기해요.</p>
            </div>
            <a class="more" href="#/about/speakers">강사진 자세히 ${icon('chevron-right')}</a>
          </div>
          <div class="speaker-scroller" role="list" aria-label="강사 5인">
            ${SPEAKERS.map(sp => `<div role="listitem">${speakerCard(sp)}</div>`).join('')}
          </div>
        </div>
      </section>

      <section class="section" aria-labelledby="howTitle">
        <div class="container">
          <div class="section-head">
            <span class="eyebrow">3분이면 끝나요</span>
            <h2 class="section-title" id="howTitle">신청 방법 3단계</h2>
          </div>
          <ol class="steps">
            <li class="card step">
              <span class="num" aria-hidden="true">1</span>
              <h3>신청서 제출</h3>
              <p>이름, 연락처, 업종, 상담받을 강사 3명을 골라요. 궁금한 점은 사전 질문에 적어 주세요.</p>
              <div class="tip">강사별 정원 9명, 먼저 신청한 순서로 배정</div>
            </li>
            <li class="card step">
              <span class="num" aria-hidden="true">2</span>
              <h3>1만 원 입금</h3>
              <p>신청 뒤 24시간 안에 ${esc(SITE.bank.name)} ${esc(SITE.bank.account)} (예금주 ${esc(SITE.bank.holder)})로 입금해요.</p>
              <div class="tip">입금자명은 신청서 이름과 같게</div>
            </li>
            <li class="card step">
              <span class="num" aria-hidden="true">3</span>
              <h3>참석 확정 문자</h3>
              <p>입금이 확인되면 확정 문자를 보내요. 장소는 1월 5일까지 확정해서 따로 안내해요.</p>
              <div class="tip">강연 전날 한 번 더 안내 문자</div>
            </li>
          </ol>
          <div class="actions mt-32" style="justify-content:center">
            <a class="btn btn-primary btn-lg" href="#/apply/${ev.id}/form">${status === 'full' ? '1회 대기 신청하기' : '1회 신청하기'}</a>
          </div>
        </div>
      </section>

      <section class="section section-surface" aria-labelledby="storyTitle">
        <div class="container">
          <div class="section-head section-head-row">
            <div>
              <span class="eyebrow">성장이야기</span>
              <h2 class="section-title" id="storyTitle">최신 글</h2>
              <p class="section-desc">강사 5인이 미리 들려주는 강연 이야기예요.</p>
            </div>
            <a class="more" href="#/stories">전체 보기 ${icon('chevron-right')}</a>
          </div>
          <div class="grid grid-3">
            ${latest.map(storyCard).join('')}
          </div>
        </div>
      </section>

      <section class="section" aria-labelledby="faqTitle">
        <div class="container">
          <div class="section-head" style="text-align:center">
            <span class="eyebrow">FAQ</span>
            <h2 class="section-title" id="faqTitle">자주 묻는 질문</h2>
          </div>
          ${faqList(FAQ)}
        </div>
      </section>`;
  }

  /* ---------- 페이지: 소개 ---------- */
  async function pageAbout() {
    const ev = EVENTS[0];
    const counts = await getCounts(ev.id);
    return `
      <div class="container">
        <div class="page-head">
          ${breadcrumb([{ label: '홈', href: '#/' }, { label: '소개' }])}
          <h1 class="page-title">오너 클래스 소개</h1>
          <p class="page-desc">예비 · 초기 창업 사장님이 오픈 준비부터 첫 신고까지 미리 배우는 오프라인 강연이에요.</p>
          <nav class="anchor-nav" aria-label="소개 페이지 안 이동">
            <a class="tab" href="#/about/what">오너 클래스란</a>
            <a class="tab" href="#/about/speakers">강사진 5인</a>
            <a class="tab" href="#/about/how">운영 방식</a>
          </nav>
        </div>
      </div>

      <section class="section story-hero" id="what" aria-labelledby="whatTitle">
        <div class="container">
          <span class="eyebrow">오너 클래스란</span>
          <h2 class="story-title" id="whatTitle">${esc(BRAND.storyTitle)}</h2>
          <p class="story-lead reveal">${esc(BRAND.story[0])}</p>
          <ul class="scene-icons reveal" aria-label="오픈 전에 한꺼번에 몰려오는 일">
            ${BRAND.scenes.map(sc => `<li><span class="icon-circle icon-circle-white">${icon(sc.icon)}</span><span>${esc(sc.label)}</span></li>`).join('')}
          </ul>
        </div>
      </section>

      <section class="section section-surface" aria-labelledby="weTitle">
        <div class="container">
          <h2 class="story-h2 reveal" id="weTitle">${esc(BRAND.story[1])}</h2>
          <p class="story-p reveal">${esc(BRAND.story[2])}</p>
          <div class="story-speakers reveal" role="list">
            ${SPEAKERS.map(sp => { const st = storyOf(sp.id); return `
              <a class="card story-sp" href="#/speakers/${sp.id}" role="listitem">
                ${photoBox(sp)}
                <span class="body">
                  <span class="field">${sp.num} ${esc(sp.fieldShort)}</span>
                  <span class="name">${esc(sp.name)}</span>
                  <span class="line">${esc(firstSentence(st.struggle))}</span>
                </span>
              </a>`; }).join('')}
          </div>
        </div>
      </section>

      <section class="section">
        <div class="container story-narrow">
          ${quoteBlock(BRAND.story[3], 'quote-big reveal')}
          <p class="story-p reveal">${esc(BRAND.story[4])}</p>
          <p class="story-p reveal">${esc(BRAND.story[5])}</p>
        </div>
      </section>

      <section class="section band-criteria" aria-labelledby="critTitle">
        <div class="container">
          <h2 id="critTitle">정답 말고, 기준을 드립니다</h2>
          <p class="reveal">${esc(BRAND.story[6])}</p>
          <ul class="criteria reveal" aria-label="운영 기준">
            <li><b>강연 10분</b><span>× 5</span></li>
            <li><b>테이블 상담 15분</b><span>× 3</span></li>
            <li><b>양식</b><span>5종</span></li>
          </ul>
        </div>
      </section>

      <section class="section">
        <div class="container story-narrow">
          <p class="story-p reveal">${esc(BRAND.story[7])}</p>
          <p class="story-end reveal">${esc(BRAND.story[8])}</p>
          <div class="actions reveal" style="justify-content:center">
            <a class="btn btn-primary btn-lg" href="#/apply/${ev.id}/form">1회 신청하기</a>
          </div>
        </div>
      </section>

      <section class="section section-surface" id="speakers" aria-labelledby="speakersTitle">
        <div class="container">
          <div class="section-head">
            <span class="eyebrow">강사진 5인</span>
            <h2 class="section-title" id="speakersTitle">분야마다 현업에서 일하는 전문가예요</h2>
            <p class="section-desc">이름을 누르면 강연 내용, 경력, 제공 양식을 자세히 볼 수 있어요.</p>
          </div>
          <div class="speaker-list">
            ${SPEAKERS.map(sp => `
              <article class="card speaker-row">
                ${photoBox(sp)}
                <div>
                  <span class="field">${sp.num} ${esc(sp.field)}</span>
                  <div class="name">${esc(sp.name)}<small>${esc(sp.title)}</small></div>
                  ${quoteBlock(storyOf(sp.id).quote, 'quote-sm')}
                  <ul>${sp.career.slice(0, 3).map(c => `<li>${esc(c)}</li>`).join('')}</ul>
                </div>
                <a class="go" href="#/speakers/${sp.id}" aria-label="${esc(sp.name)} 강사 상세">강사 상세 ${icon('arrow-right')}</a>
              </article>`).join('')}
          </div>
        </div>
      </section>

      <section class="section" id="how" aria-labelledby="howTitle2">
        <div class="container">
          <div class="section-head">
            <span class="eyebrow">운영 방식</span>
            <h2 class="section-title" id="howTitle2">이렇게 진행해요</h2>
          </div>
          <div class="how-grid">
            <div class="card how">
              <span class="icon-circle">${icon('calendar')}</span>
              <div><h3>회차 운영</h3><p>1회는 ${esc(ev.dateText)} ${esc(ev.timeText)}에 열어요. 다음 회차는 신청자 지역과 수요를 보고 정하고, 알림 신청한 분께 먼저 알려 드려요.</p></div>
            </div>
            <div class="card how">
              <span class="icon-circle">${icon('map-pin')}</span>
              <div><h3>장소 확정</h3><p>${esc(ev.placeNote)} 장소가 바뀌어 참석이 어려우면 전액 환불해요.</p></div>
            </div>
            <div class="card how">
              <span class="icon-circle">${icon('message-circle')}</span>
              <div><h3>테이블 상담</h3><p>신청서에서 고른 강사 3명을 15분씩 3라운드로 만나요. 강사별 정원은 9명이고, 먼저 신청한 순서로 배정해요.</p></div>
            </div>
            <div class="card how">
              <span class="icon-circle">${icon('banknote')}</span>
              <div><h3>참가비 1만 원</h3><p>신청서 제출 뒤 24시간 안에 입금하면 확정돼요. 노쇼를 막기 위한 비용이고, 경품 추첨과 다과가 포함돼요.</p></div>
            </div>
            <div class="card how">
              <span class="icon-circle">${icon('gift')}</span>
              <div><h3>참석자 혜택</h3><p>강사별 A4 양식 5종을 전원에게 드리고, 노무 · 세무 무료 상담을 받을 수 있어요. 경품은 현장에서 추첨해요.</p></div>
            </div>
            <div class="card how">
              <span class="icon-circle">${icon('circle-check')}</span>
              <div><h3>환불과 개인정보</h3><p>신청 마감일까지 전액 환불해요. 신청 정보는 강연 운영에만 쓰고, 강사 5인에게는 상담 준비를 위해서만 전달해요. <a href="#/refund">환불 규정</a> · <a href="#/privacy">개인정보처리방침</a></p></div>
            </div>
          </div>
          <div class="mt-40">
            ${ctaBand(ev, counts, '오너 클래스 1회에 함께하세요', `${ev.dateText} ${ev.timeText} · 참가비 ${ev.feeText} · 신청 마감 ${ev.deadlineText}`)}
          </div>
        </div>
      </section>`;
  }

  /* ---------- 페이지: 강사 상세 ---------- */
  async function pageSpeaker(id) {
    const sp = speakerById(id);
    if (!sp) return pageNotFound();
    const st = storyOf(sp.id);
    const ev = EVENTS[0];
    const counts = await getCounts(ev.id);
    const column = STORIES.find(s => s.speakerId === sp.id && s.type === 'column');
    const idx = SPEAKERS.indexOf(sp);
    const prev = SPEAKERS[(idx - 1 + SPEAKERS.length) % SPEAKERS.length];
    const next = SPEAKERS[(idx + 1) % SPEAKERS.length];
    const lecture = st ? st.lecture : { title: sp.topic, form: sp.form, benefit: sp.benefit };
    return `
      <section class="sp-hero" aria-labelledby="spName">
        <div class="shape" aria-hidden="true"></div>
        <div class="ring" aria-hidden="true"></div>
        <div class="container sp-hero-inner">
          <div>
            <div class="top mb-16">
              <span class="badge badge-open">오너 클래스 1회 · 강사 소개</span>
              <span class="when">${esc(ev.dateShort)} 오후 2시</span>
            </div>
            ${photoBox(sp)}
          </div>
          <div>
            <span class="field"><span class="circ" aria-hidden="true">${idx + 1}</span>${esc(sp.field)}</span>
            <h1 id="spName">${esc(sp.name)}</h1>
            <p class="title">${esc(sp.title)}</p>
            ${st ? quoteBlock(st.quote, 'quote-hero') : ''}
          </div>
        </div>
      </section>
      <div class="sp-band">
        <div class="container row">
          <div><span class="lbl">이번 강연</span><span class="big">${esc(lecture.title)}</span></div>
          <div><span class="pill">제공 양식</span><span>${esc(lecture.form)}</span></div>
        </div>
      </div>

      <div class="container sp-body">
        ${st ? `
        <section class="span-2" aria-labelledby="spStory">
          <h2 class="block-title" id="spStory">${esc(sp.name)} 강사의 이야기</h2>
          <div class="sp-story-grid">${storyBlocks(st)}</div>
        </section>` : ''}

        <section class="span-2" aria-labelledby="spLecture">
          <h2 class="block-title" id="spLecture">이번 강연에서 드릴 것</h2>
          <div class="grid grid-3 sp-boxes">
            <div class="card card-light">
              <span class="icon-circle icon-circle-white">${icon('mic')}</span>
              <h3>이번 강연</h3>
              <p>${esc(lecture.title)}</p>
            </div>
            <div class="card card-light">
              <span class="icon-circle icon-circle-white">${icon('clipboard-list')}</span>
              <h3>제공 양식 (참석자 전원)</h3>
              <p>${esc(lecture.form)}</p>
            </div>
            <div class="card card-light">
              <span class="icon-circle icon-circle-white">${icon('gift')}</span>
              <h3>경품 · 상담</h3>
              <p>${esc(lecture.benefit)}</p>
            </div>
          </div>
        </section>

        <section aria-labelledby="spIntro">
          <h2 class="block-title" id="spIntro">강사 소개</h2>
          <p style="font-size:17px;line-height:1.8">${esc(sp.intro)}</p>
          <div class="stat-grid mt-24">
            ${sp.stats.map(s => `<div class="card stat"><div class="v">${esc(s.value)}</div><div class="l">${esc(s.label)}</div></div>`).join('')}
          </div>
        </section>
        <section aria-labelledby="spOutline">
          <h2 class="block-title" id="spOutline">강연에서 다뤄요</h2>
          <ol class="outline-list">
            ${sp.outline.map((o, i) => `<li><span class="n" aria-hidden="true">${i + 1}</span><span>${esc(o)}</span></li>`).join('')}
          </ol>
          <details class="accordion mt-24">
            <summary>주요 경력 ${icon('chevron-down', 'chev')}</summary>
            <div class="inner">
              <ul class="career-list">${sp.career.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
              <ul class="tag-list mt-16">${sp.tags.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
            </div>
          </details>
        </section>

        ${column ? `
        <section class="span-2" aria-labelledby="spColumn">
          <h2 class="block-title" id="spColumn">미리 보는 강연</h2>
          <a class="card" href="#/stories/${column.slug}" style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">
            <span class="icon-circle">${icon('file-text')}</span>
            <span style="flex:1;min-width:200px">
              <span class="badge badge-soft">${esc(column.typeLabel)}</span>
              <h3 style="font-size:18px;margin-top:8px">${esc(column.title)}</h3>
              <p class="text-muted mt-8" style="font-size:14px">${esc(column.summary)}</p>
            </span>
            <span class="btn btn-outline btn-sm">글 읽기 ${icon('arrow-right')}</span>
          </a>
        </section>` : ''}

        <div class="span-2 cta-band">
          <div>
            <h3>${esc(sp.name)} 강사와 테이블에서 만나요</h3>
            <p>${esc(ev.dateText)} ${esc(ev.timeText)} · 참가비 ${esc(ev.feeText)} · 신청할 때 상담받을 강사 3명을 골라요</p>
          </div>
          <a class="btn btn-white btn-lg" href="#/apply/${ev.id}/form?speaker=${sp.id}">이 강사님께 상담 신청하기</a>
        </div>
        <nav class="span-2 sp-nav" aria-label="다른 강사 보기">
          <a href="#/speakers/${prev.id}">${icon('chevron-left')} ${esc(prev.name)} · ${esc(prev.fieldShort)}</a>
          <a href="#/about/speakers">강사진 전체</a>
          <a href="#/speakers/${next.id}">${esc(next.name)} · ${esc(next.fieldShort)} ${icon('chevron-right')}</a>
        </nav>
      </div>`;
  }

  /* ---------- 페이지: 교육 목록 ---------- */
  async function pageApplyList() {
    const ev = EVENTS[0];
    const counts = await getCounts(ev.id);
    return `
      <div class="container">
        <div class="page-head">
          ${breadcrumb([{ label: '홈', href: '#/' }, { label: '교육신청' }])}
          <h1 class="page-title">교육신청</h1>
          <p class="page-desc">모집 중인 회차를 확인하고 3분 안에 신청해요. 신청서 제출 뒤 24시간 안에 입금하면 참석이 확정돼요.</p>
        </div>
      </div>
      <section class="section" style="padding-top:32px">
        <div class="container">
          <h2 class="block-title">모집 중</h2>
          <div class="grid event-grid">
            ${eventCard(ev, counts)}
            ${notifyCard()}
          </div>
          <h2 class="block-title mt-40">신청 방법</h2>
          <ol class="steps">
            <li class="card card-surface step"><span class="num" aria-hidden="true">1</span><h3>신청서 제출</h3><p>이름 · 연락처 · 업종 · 상담받을 강사 3명. 사전 질문도 적을 수 있어요.</p></li>
            <li class="card card-surface step"><span class="num" aria-hidden="true">2</span><h3>1만 원 입금</h3><p>24시간 안에 ${esc(SITE.bank.name)} ${esc(SITE.bank.account)} (예금주 ${esc(SITE.bank.holder)})</p></li>
            <li class="card card-surface step"><span class="num" aria-hidden="true">3</span><h3>참석 확정 문자</h3><p>입금 확인 뒤 확정 문자, 장소는 1월 5일까지 따로 안내해요.</p></li>
          </ol>
          <h2 class="block-title mt-40">자주 묻는 질문</h2>
          ${faqList(FAQ)}
        </div>
      </section>`;
  }

  /* ---------- 페이지: 교육 상세 ---------- */
  async function pageEventDetail(id) {
    const ev = eventById(id);
    if (!ev) return pageNotFound();
    const counts = await getCounts(ev.id);
    const status = eventStatus(ev, counts);
    const left = seatsLeft(ev, counts);
    const closed = status === 'closed';
    const ctaLabel = status === 'full' ? '대기 신청하기' : '신청하기';
    return `
      <section class="detail-hero" aria-labelledby="evTitle">
        <div class="container">
          ${breadcrumb([{ label: '홈', href: '#/' }, { label: '교육신청', href: '#/apply' }, { label: ev.title }])}
          ${statusBadge(status, 'badge-lg')}
          <h1 id="evTitle">${esc(ev.title)}</h1>
          <p class="sub">${esc(ev.subtitle)}</p>
          <p class="audience">${esc(ev.audience)} · 세무 · 노무 · 마케팅 · 콘텐츠 · 청소 전문가 5인 공동 강연</p>
          <div class="summary-grid" role="list" aria-label="강연 요약">
            <div class="summary-box" role="listitem"><div class="k">${icon('calendar')}일시</div><div class="v">${esc(ev.dateText)}</div><div class="d">${esc(ev.timeText)}</div></div>
            <div class="summary-box" role="listitem"><div class="k">${icon('map-pin')}장소</div><div class="v">${esc(ev.place)}</div><div class="d">1월 5일 확정 · 문자 안내</div></div>
            <div class="summary-box" role="listitem"><div class="k">${icon('banknote')}참가비</div><div class="v">${esc(ev.feeText)}</div><div class="d">입금 확인 뒤 확정</div></div>
            <div class="summary-box" role="listitem"><div class="k">${icon('users')}정원</div><div class="v">${esc(ev.capacityText)}</div><div class="d">${closed ? '신청 마감' : status === 'full' ? '대기 신청 접수 중' : seatsText(ev, counts)}</div></div>
            <div class="summary-box" role="listitem"><div class="k">${icon('clock')}신청 마감</div><div class="v">${esc(ev.deadlineText)}</div><div class="d">선착순 · 입금 순 확정</div></div>
          </div>
        </div>
      </section>

      <div class="container detail-layout">
        <div class="detail-main">
          <section aria-labelledby="t0" class="why-section">
            <h2 class="block-title" id="t0">왜 이 강연인가</h2>
            <div class="card card-light why-card">
              <p class="why-lines">${BRAND.summary.map(l => `<span>${esc(l)}</span>`).join('')}</p>
              <a class="btn btn-outline btn-sm" href="#/about/what">우리 이야기 보기 ${icon('arrow-right')}</a>
            </div>
          </section>

          <section aria-labelledby="t1">
            <h2 class="block-title" id="t1"><span class="idx" aria-hidden="true">01</span>시간표</h2>
            <table class="timetable">
              <caption class="sr-only">오너 클래스 1회 시간표</caption>
              <thead><tr><th scope="col">시간</th><th scope="col">내용</th></tr></thead>
              <tbody>
                ${ev.schedule.map(s => `
                  <tr class="${s.highlight ? 'hl' : ''}">
                    <th scope="row">${esc(s.time)}</th>
                    <td><b>${esc(s.title)}</b>${s.desc ? `<span>${esc(s.desc)}</span>` : ''}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </section>

          <section aria-labelledby="t2">
            <h2 class="block-title" id="t2"><span class="idx" aria-hidden="true">02</span>강사 5인과 주제</h2>
            <div class="grid grid-2">
              ${SPEAKERS.map(sp => `
                <a class="card topic-card" href="#/speakers/${sp.id}">
                  <span class="icon-circle">${icon(sp.icon)}</span>
                  <span>
                    <span class="label">${sp.num} ${esc(sp.field)} · ${esc(sp.name)}</span>
                    <h3>${esc(sp.topic)}</h3>
                    <p>${esc(sp.title)}</p>
                  </span>
                  <span class="go">${icon('chevron-right')}</span>
                </a>`).join('')}
            </div>
          </section>

          <section aria-labelledby="t3">
            <h2 class="block-title" id="t3"><span class="idx" aria-hidden="true">03</span>참석하면 받는 것</h2>
            <div class="benefit-grid">
              <div class="benefit-col">
                <h3>${icon('circle-check', 'text-blue')} 참석자 전원</h3>
                <ul class="benefit-list">
                  ${ev.benefitsAll.map(b => `<li>${icon('check')}<span><b>${esc(b.title)}</b><span>${esc(b.desc)}</span></span></li>`).join('')}
                </ul>
              </div>
              <div class="benefit-col">
                <h3>${icon('gift', 'text-blue')} 추첨 경품</h3>
                <ul class="benefit-list">
                  ${ev.prizes.map(p => `<li>${icon('gift')}<span><b>${esc(p.title)}</b><span>${esc(p.by)} 제공</span></span></li>`).join('')}
                </ul>
                <p class="text-muted mt-16" style="font-size:14px">경품은 16:05 이후 현장에 계신 분을 대상으로 추첨해요.</p>
              </div>
            </div>
          </section>

          <section aria-labelledby="t4">
            <h2 class="block-title" id="t4"><span class="idx" aria-hidden="true">04</span>장소 안내</h2>
            <div class="card card-light place-box">
              <span class="icon-circle">${icon('map-pin')}</span>
              <div>
                <b>${esc(ev.place)}</b>
                <p>${esc(ev.placeNote)}</p>
                <p class="mt-8">${esc(ev.doorText)}이고, 주차 안내는 장소 확정 문자에 함께 보내 드려요. 장소가 바뀌어 참석이 어려우면 전액 환불해요.</p>
              </div>
            </div>
          </section>

          <section aria-labelledby="t5">
            <h2 class="block-title" id="t5"><span class="idx" aria-hidden="true">05</span>환불 규정과 개인정보 안내</h2>
            <details class="accordion">
              <summary>${icon('banknote', 'text-blue')} 환불 규정 ${icon('chevron-down', 'chev')}</summary>
              <div class="inner">
                <ul class="policy-list">
                  ${REFUND_POLICY.map(r => `<li><b>${esc(r.title)}</b><p>${esc(r.desc)}</p></li>`).join('')}
                </ul>
                <p class="mt-16"><a href="#/refund">환불 규정 전체 보기</a></p>
              </div>
            </details>
            <details class="accordion">
              <summary>${icon('file-text', 'text-blue')} 개인정보 수집 · 이용 및 제3자 제공 안내 ${icon('chevron-down', 'chev')}</summary>
              <div class="inner">
                ${PRIVACY_POLICY.slice(0, 4).map(p => `
                  <h3 style="font-size:16px;margin:14px 0 6px">${esc(p.title)}</h3>
                  <ul class="policy-sub">${p.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`).join('')}
                <p class="mt-16"><a href="#/privacy">개인정보처리방침 전체 보기</a></p>
              </div>
            </details>
          </section>

          <section aria-labelledby="t6">
            <h2 class="block-title" id="t6"><span class="idx" aria-hidden="true">06</span>자주 묻는 질문</h2>
            ${faqList(FAQ)}
          </section>

          ${ctaBand(ev, counts, '3분이면 신청이 끝나요', `신청서 제출 → 1만 원 입금 → 참석 확정 문자. 신청 마감 ${ev.deadlineText}`)}
        </div>

        <aside class="detail-aside" aria-label="신청하기">
          <div class="card sticky-card">
            ${statusBadge(status)}
            <div class="price mt-16">${esc(ev.feeText)}<small>참가비 · 1인</small></div>
            <ul>
              <li>${icon('calendar')}<span>${esc(ev.dateText)} ${esc(ev.timeText)}</span></li>
              <li>${icon('map-pin')}<span>${esc(ev.place)}</span></li>
              <li>${icon('users')}<span>정원 ${esc(ev.capacityText)} · 강사 테이블 상담 15분 × 3</span></li>
              <li>${icon('clock')}<span>신청 마감 ${esc(ev.deadlineText)}</span></li>
            </ul>
            ${closed
              ? `<a class="btn btn-outline btn-block" href="#/apply">다음 회차 알림 받기</a>`
              : `<a class="btn btn-primary btn-block btn-lg" href="#/apply/${ev.id}/form">${ctaLabel}</a>`}
            <p class="seats">${closed ? '신청이 마감됐어요' : status === 'full' ? '정원이 다 찼어요 · 대기 신청 접수 중' : seatsText(ev, counts, true)}</p>
            <button class="btn btn-ghost btn-block mt-8" type="button" data-action="share" data-hash="#/apply/${ev.id}">${icon('share-2')} 카카오톡으로 공유</button>
          </div>
        </aside>
      </div>`;
  }

  /* ---------- 페이지: 신청서 ---------- */
  async function pageApplyForm(id, preSpeaker) {
    const ev = eventById(id);
    if (!ev) return pageNotFound();
    const counts = await getCounts(ev.id);
    const status = eventStatus(ev, counts);
    const closed = status === 'closed';
    const waitlist = status === 'full';
    const pre = speakerById(preSpeaker);

    if (USE_GFORM && !closed) return pageApplyGform(ev, status, pre);

    if (closed) {
      return `
        <div class="container form-page">
          <div class="form-head">
            ${breadcrumb([{ label: '홈', href: '#/' }, { label: '교육신청', href: '#/apply' }, { label: ev.title, href: `#/apply/${ev.id}` }, { label: '신청서' }])}
            <h1>${esc(ev.title)} 신청이 마감됐어요</h1>
            <p>신청 마감일(${esc(ev.deadlineText)})이 지났어요. 다음 회차 알림을 신청하면 접수가 열릴 때 먼저 알려 드려요.</p>
          </div>
          ${notifyCard()}
          <div class="actions mt-24"><a class="btn btn-outline" href="#/">메인으로</a></div>
        </div>`;
    }

    const speakerChoices = SPEAKERS.map(sp => {
      const n = counts.bySpeaker[sp.id] || 0;
      // 대기 신청은 자리가 나야 배정되므로 강사별 마감으로 선택을 막지 않아요
      const full = !waitlist && n >= SITE.perSpeakerMax;
      const left = Math.max(0, SITE.perSpeakerMax - n);
      return `
        <label class="choice">
          <input type="checkbox" name="speakers" value="${sp.id}" ${full ? 'disabled' : ''} ${pre && pre.id === sp.id && !full ? 'checked' : ''} aria-describedby="spState${sp.id}">
          <span class="box">
            <span class="avatar photo photo-round" aria-hidden="true"><span class="ph">${icon(sp.icon)}</span><img src="${sp.photo}" alt="" onerror="this.remove()"></span>
            <span class="info">
              <b>${esc(sp.name)} <span class="text-muted" style="font-weight:600;font-size:13px">${esc(sp.field)}</span></b>
              <span class="t">${esc(sp.topic)}</span>
            </span>
            <span class="state" id="spState${sp.id}">
              ${full ? `<span class="badge badge-closed">마감</span>` : `<span class="check" aria-hidden="true">${icon('check')}</span>`}
              <small>${full ? `정원 ${SITE.perSpeakerMax}명 마감` : waitlist ? '자리가 나면 배정' : `남은 자리 ${left}석`}</small>
            </span>
          </span>
        </label>`;
    }).join('');

    return `
      <div class="container form-page">
        <div class="form-head">
          ${breadcrumb([{ label: '홈', href: '#/' }, { label: '교육신청', href: '#/apply' }, { label: ev.title, href: `#/apply/${ev.id}` }, { label: '신청서' }])}
          <h1>${esc(ev.title)} ${waitlist ? '대기 신청' : '신청서'}</h1>
          <p>3분이면 끝나요. 제출 뒤 24시간 안에 1만 원을 입금하면 참석이 확정돼요.</p>
        </div>

        <div class="card card-light form-event">
          <span class="icon-circle">${icon('calendar')}</span>
          <div>
            <b>${esc(ev.title)} · ${esc(ev.subtitle)}</b>
            <span>${esc(ev.dateText)} ${esc(ev.timeText)} · ${esc(ev.place)} · 참가비 ${esc(ev.feeText)}</span>
          </div>
        </div>

        ${waitlist ? `
        <div class="form-alert form-alert-warn" role="status">
          ${icon('circle-alert')}
          <div><b>정원 ${ev.capacity}명이 모두 찼어요. 대기 신청으로 접수돼요.</b>자리가 나면 대기 순서대로 문자로 알려 드리고, 그때 입금 안내를 보내요. 지금은 입금하지 않아도 돼요.</div>
        </div>` : `
        <div class="form-alert form-alert-info" role="status">
          ${icon('info')}
          <div><b>남은 자리 ${seatsLeft(ev, counts)}석</b>강사 테이블 상담은 강사별 ${SITE.perSpeakerMax}명까지예요. 먼저 신청한 순서로 배정해요.</div>
        </div>`}

        <form id="applyForm" data-form="apply" data-event="${ev.id}" data-waitlist="${waitlist ? '1' : '0'}" novalidate>
          <div class="form-summary-error" id="formSummaryError" role="alert" tabindex="-1"></div>

          <fieldset class="fieldset">
            <legend>기본 정보</legend>
            <div class="field">
              <label class="label" for="fName">이름<span class="req" aria-hidden="true">*</span><span class="sr-only">(필수)</span></label>
              <input class="input" id="fName" name="name" type="text" autocomplete="name" placeholder="실명을 적어 주세요" required maxlength="20" aria-describedby="fNameErr">
              <p class="error" id="fNameErr">${icon('circle-alert')}이름을 적어 주세요</p>
            </div>
            <div class="field">
              <label class="label" for="fPhone">휴대폰<span class="req" aria-hidden="true">*</span><span class="sr-only">(필수)</span></label>
              <input class="input" id="fPhone" name="phone" type="tel" inputmode="numeric" autocomplete="tel" placeholder="010-0000-0000" required aria-describedby="fPhoneHint fPhoneErr">
              <p class="hint" id="fPhoneHint">확정 문자와 장소 안내를 이 번호로 보내요.</p>
              <p class="error" id="fPhoneErr">${icon('circle-alert')}휴대폰 번호를 확인해 주세요</p>
            </div>
            <div class="field">
              <label class="label" for="fIndustry">업종<span class="req" aria-hidden="true">*</span><span class="sr-only">(필수)</span></label>
              <select class="select" id="fIndustry" name="industry" required aria-describedby="fIndustryErr">
                <option value="">업종을 골라 주세요</option>
                ${INDUSTRIES.map(i => `<option value="${esc(i)}">${esc(i)}</option>`).join('')}
              </select>
              <p class="error" id="fIndustryErr">${icon('circle-alert')}업종을 골라 주세요</p>
            </div>
            <div class="field" id="industryEtcWrap" hidden>
              <label class="label" for="fIndustryEtc">업종 직접 입력<span class="req" aria-hidden="true">*</span></label>
              <input class="input" id="fIndustryEtc" name="industryEtc" type="text" placeholder="예: 반려동물 미용" maxlength="30" aria-describedby="fIndustryEtcErr">
              <p class="error" id="fIndustryEtcErr">${icon('circle-alert')}업종을 적어 주세요</p>
            </div>
          </fieldset>

          <fieldset class="fieldset">
            <legend>창업 단계<span class="req" aria-hidden="true">*</span><span class="sr-only">(필수)</span></legend>
            <p class="legend-desc">지금 어디쯤인지 알려 주시면 강사가 상담을 준비해요.</p>
            <div class="choice-grid" role="radiogroup" aria-describedby="fStageErr">
              ${STAGES.map(s => `
                <label class="choice">
                  <input type="radio" name="stage" value="${s.value}" required>
                  <span class="box"><b>${esc(s.label)}</b><span>${esc(s.desc)}</span></span>
                </label>`).join('')}
            </div>
            <p class="error" id="fStageErr">${icon('circle-alert')}창업 단계를 골라 주세요</p>
          </fieldset>

          <fieldset class="fieldset">
            <legend>사는 지역<span class="req" aria-hidden="true">*</span><span class="sr-only">(필수)</span></legend>
            <p class="legend-desc">장소를 정할 때 신청자 지역을 참고해요.</p>
            <div class="row-2 row-2-narrow">
              <div>
                <label class="label" for="fRegion">시 · 도</label>
                <select class="select" id="fRegion" name="region" required aria-describedby="fRegionErr">
                  <option value="">선택</option>
                  ${REGIONS.map(r => `<option value="${esc(r)}">${esc(r)}</option>`).join('')}
                </select>
                <p class="error" id="fRegionErr">${icon('circle-alert')}시 · 도를 골라 주세요</p>
              </div>
              <div>
                <label class="label" for="fDistrict">시 · 군 · 구</label>
                <input class="input" id="fDistrict" name="district" type="text" placeholder="예: 고양시 일산서구" required maxlength="30" aria-describedby="fDistrictErr">
                <p class="error" id="fDistrictErr">${icon('circle-alert')}시 · 군 · 구를 적어 주세요</p>
              </div>
            </div>
          </fieldset>

          <fieldset class="fieldset">
            <legend>상담받을 강사 3명<span class="req" aria-hidden="true">*</span><span class="sr-only">(필수)</span></legend>
            <p class="legend-desc">5명 중 정확히 3명을 골라요. 15분씩 3라운드로 테이블에서 만나요. 강사별 정원 ${SITE.perSpeakerMax}명.</p>
            <div class="pick-counter" id="pickCounter" aria-live="polite">${icon('users')} 3명 중 0명 선택</div>
            <div class="speaker-pick" id="speakerPick" aria-describedby="fSpeakersErr">
              ${speakerChoices}
            </div>
            <p class="error" id="fSpeakersErr">${icon('circle-alert')}강사를 정확히 3명 골라 주세요</p>
          </fieldset>

          <fieldset class="fieldset">
            <legend>사전 질문<span class="opt">선택</span></legend>
            <p class="legend-desc">강사에게 미리 묻고 싶은 걸 적어 주세요. 여럿이 물은 질문은 15:10 공통 답변 시간에 다뤄요.</p>
            <div class="field">
              <label class="sr-only" for="fQuestion">사전 질문</label>
              <textarea class="textarea" id="fQuestion" name="question" maxlength="500" placeholder="예: 오픈 전에 사업자등록을 먼저 해야 하나요? 아르바이트 한 명도 근로계약서를 써야 하나요?" aria-describedby="fQuestionHint"></textarea>
              <p class="hint" id="fQuestionHint"><span id="qCount">0</span> / 500자</p>
            </div>
          </fieldset>

          <fieldset class="fieldset">
            <legend>입금 정보</legend>
            <div class="field">
              <label class="label" for="fDepositor">입금자명<span class="req" aria-hidden="true">*</span><span class="sr-only">(필수)</span></label>
              <input class="input" id="fDepositor" name="depositor" type="text" placeholder="입금할 때 쓸 이름" required maxlength="20" aria-describedby="fDepositorHint fDepositorErr">
              <p class="hint" id="fDepositorHint">기본값은 이름과 같아요. 다른 이름으로 입금하면 여기에 그 이름을 적어 주세요. ${waitlist ? '대기 신청은 자리가 났을 때 입금 안내를 보내요.' : `${esc(SITE.bank.name)} ${esc(SITE.bank.account)} (예금주 ${esc(SITE.bank.holder)}) · 10,000원`}</p>
              <p class="error" id="fDepositorErr">${icon('circle-alert')}입금자명을 적어 주세요</p>
            </div>
          </fieldset>

          <fieldset class="fieldset">
            <legend>동의</legend>
            <div class="consent">
              <label class="consent-all">
                <input type="checkbox" id="agreeAll" aria-label="전체 동의">
                <span><span class="t">전체 동의</span><span class="d">필수 2개와 선택 1개에 모두 동의해요.</span></span>
              </label>
              <label>
                <input type="checkbox" name="agreePrivacy" required aria-describedby="fAgreeErr">
                <span><span class="t">개인정보 수집 · 이용 동의 <span class="text-blue">(필수)</span></span><span class="d">이름, 휴대폰, 업종, 창업 단계, 지역, 사전 질문, 입금자명을 강연 운영과 안내 문자 발송에 써요. 강연 종료 뒤 6개월까지 보관해요.</span></span>
              </label>
              <details class="accordion" style="margin:0">
                <summary style="font-size:15px;padding:12px 16px">${icon('file-text', 'text-blue')} 개인정보 수집 · 이용 및 제3자 제공 안내 자세히 보기 ${icon('chevron-down', 'chev')}</summary>
                <div class="inner" style="padding:0 16px 16px">
                  ${PRIVACY_POLICY.slice(0, 5).map(p => `
                    <h3 style="font-size:15px;margin:12px 0 6px">${esc(p.title)}</h3>
                    <ul class="policy-sub">${p.items.map(i => `<li style="font-size:14px">${esc(i)}</li>`).join('')}</ul>`).join('')}
                </div>
              </details>
              <label>
                <input type="checkbox" name="agreeThird" required aria-describedby="fAgreeErr">
                <span><span class="t">강사 5인에게 제3자 제공 동의 <span class="text-blue">(필수)</span></span><span class="d">테이블 상담 준비를 위해 ${SPEAKERS.map(s => esc(s.name)).join(', ')} 강사에게 이름, 업종, 창업 단계, 사전 질문을 전달해요. 강연 종료 뒤 3개월까지 보관해요.</span></span>
              </label>
              <label>
                <input type="checkbox" name="agreeMarketing">
                <span><span class="t">다음 회차 안내 문자 수신 <span class="text-muted">(선택)</span></span><span class="d">2회 이후 일정이 정해지면 문자로 알려 드려요. 문자 회신으로 언제든 거부할 수 있어요.</span></span>
              </label>
            </div>
            <p class="error" id="fAgreeErr">${icon('circle-alert')}필수 동의 항목에 체크해 주세요</p>
          </fieldset>

          <div class="form-foot">
            <button class="btn btn-primary btn-lg" type="submit" id="submitBtn">${waitlist ? '대기 신청하기' : '신청서 제출하기'}</button>
            <p class="note">${waitlist ? '자리가 나면 문자로 알려 드려요.' : '제출하면 입금 계좌를 바로 안내해요. 24시간 안에 입금하면 확정돼요.'}</p>
          </div>
        </form>
      </div>`;
  }

  /* ---------- 페이지: 구글 폼 접수 안내 (SITE.applyForm.url 이 있을 때) ---------- */
  function pageApplyGform(ev, status, pre) {
    const waitlist = status === 'full';
    const bank = SITE.bank;
    const label = waitlist ? '대기 신청하기' : '신청서 작성하기';
    return `
      <div class="container form-page">
        <div class="form-head">
          ${breadcrumb([{ label: '홈', href: '#/' }, { label: '교육신청', href: '#/apply' }, { label: ev.title, href: `#/apply/${ev.id}` }, { label: '신청서' }])}
          <h1>${esc(ev.title)} ${waitlist ? '대기 신청' : '신청'}</h1>
          <p>신청서는 구글 폼에서 받아요. 3분이면 끝나요.</p>
        </div>

        <div class="card card-light form-event">
          <span class="icon-circle">${icon('calendar')}</span>
          <div>
            <b>${esc(ev.title)} · ${esc(ev.subtitle)}</b>
            <span>${esc(ev.dateText)} ${esc(ev.timeText)} · ${esc(ev.place)} · 참가비 ${esc(ev.feeText)}</span>
          </div>
        </div>

        ${waitlist ? `
        <div class="form-alert form-alert-warn" role="status">
          ${icon('circle-alert')}
          <div><b>정원 ${ev.capacity}명이 모두 찼어요. 대기 신청으로 접수돼요.</b>자리가 나면 대기 순서대로 문자로 알려 드리고, 그때 입금 안내를 보내요. 지금은 입금하지 않아도 돼요.</div>
        </div>` : `
        <div class="form-alert form-alert-info" role="status">
          ${icon('info')}
          <div><b>선착순 ${ev.capacity}명 · 입금 순으로 확정돼요</b>강사 테이블 상담은 강사별 ${SITE.perSpeakerMax}명까지예요. 신청서를 낸 순서로 배정해요.</div>
        </div>`}

        ${pre ? `
        <div class="form-alert form-alert-info" role="status">
          ${icon('user-check')}
          <div><b>${esc(pre.name)} 강사 상담을 신청하시려고요?</b>구글 폼의 "1:1로 만나고 싶은 강사 3명" 질문에서 <strong>${esc(GFORM_FIELD[pre.id] || pre.fieldShort)}</strong>(${esc(pre.name)} 강사)을 1순위로 골라 주세요.</div>
        </div>` : ''}
        <div class="form-foot" style="margin-top:0">
          <a class="btn btn-primary btn-lg" href="${esc(GFORM)}" target="_blank" rel="noopener">${icon('external-link')} 구글 폼에서 ${label}</a>
          <p class="note">새 탭에서 구글 폼이 열려요. 열리지 않으면 아래 버튼으로 주소를 복사해 브라우저에 붙여 넣어 주세요.</p>
          <button class="btn btn-ghost" type="button" data-action="copy" data-copy="${esc(GFORM)}" data-done="신청서 주소를 복사했어요">${icon('copy')} 신청서 주소 복사</button>
        </div>

        <ol class="done-steps" aria-label="신청 순서">
          ${waitlist ? `
            <li><span class="n">1</span><span><b>구글 폼으로 대기 신청</b><span>이름, 휴대폰, 업종, 상담받을 강사 3명을 적어요.</span></span></li>
            <li><span class="n">2</span><span><b>자리가 나면 문자 안내</b><span>대기 순서대로 연락드리고, 24시간 안에 입금하면 확정돼요.</span></span></li>
            <li><span class="n">3</span><span><b>참석 확정 · 장소 안내</b><span>장소는 1월 5일까지 확정해서 문자로 알려 드려요.</span></span></li>
          ` : `
            <li><span class="n">1</span><span><b>구글 폼 작성</b><span>이름, 휴대폰, 업종, 상담받을 강사 3명, 사전 질문을 적어요.</span></span></li>
            <li><span class="n">2</span><span><b>24시간 안에 1만 원 입금</b><span>입금자명이 신청 이름과 같아야 확인이 빨라요.</span></span></li>
            <li><span class="n">3</span><span><b>참석 확정 문자 · 장소 안내</b><span>입금이 확인되면 확정 문자를, 1월 5일까지 장소 안내를 보내요.</span></span></li>
          `}
        </ol>

        ${waitlist ? '' : `
        <div class="card card-light account-card mt-24">
          <p class="bank">${esc(bank.name)}</p>
          <p class="num">${esc(bank.account)}</p>
          <p class="holder">예금주 ${esc(bank.holder)}</p>
          <span class="amount">${bank.amount.toLocaleString('ko-KR')}원</span>
          <button class="btn btn-navy" type="button" data-action="copy" data-copy="${esc(bank.account)}" data-done="계좌번호를 복사했어요">${icon('copy')} 계좌번호 복사</button>
        </div>`}

        <p class="text-muted mt-24" style="font-size:14px;text-align:center">내용을 바꾸거나 취소하려면 문의처로 연락 주세요. 환불은 <a href="#/refund">환불 규정</a>을 따라요.</p>
      </div>`;
  }

  function bindApplyForm() {
    const form = $('#applyForm');
    if (!form) return;
    const ev = eventById(form.dataset.event);
    const waitlist = form.dataset.waitlist === '1';

    const name = $('#fName'), phone = $('#fPhone'), industry = $('#fIndustry'), industryEtc = $('#fIndustryEtc');
    const etcWrap = $('#industryEtcWrap'), depositor = $('#fDepositor'), question = $('#fQuestion'), qCount = $('#qCount');
    const counter = $('#pickCounter');
    const summary = $('#formSummaryError');

    // 입금자명 기본값 = 이름 (사용자가 직접 고치기 전까지 따라가요)
    let depositorTouched = false;
    depositor.addEventListener('input', () => { depositorTouched = depositor.value.trim() !== '' && depositor.value !== name.value; });
    name.addEventListener('input', () => { if (!depositorTouched) depositor.value = name.value; });

    phone.addEventListener('input', () => {
      const pos = phone.selectionStart;
      const before = phone.value.length;
      phone.value = formatPhone(phone.value);
      const diff = phone.value.length - before;
      try { phone.setSelectionRange(pos + diff, pos + diff); } catch (e) { /* ignore */ }
    });

    industry.addEventListener('change', () => {
      const etc = industry.value.startsWith('기타');
      etcWrap.hidden = !etc;
      industryEtc.required = etc;
      if (etc) industryEtc.focus();
    });

    question.addEventListener('input', () => { qCount.textContent = question.value.length; });

    // 강사 3명 선택 제한
    const boxes = $$('input[name="speakers"]', form);
    function updatePick() {
      const checked = boxes.filter(b => b.checked);
      const n = checked.length;
      counter.innerHTML = `${icon('users')} 3명 중 ${n}명 선택${n === SITE.pickCount ? ' · 완료' : ''}`;
      counter.classList.toggle('done', n === SITE.pickCount);
      boxes.forEach(b => {
        if (b.dataset.full === '1') return;
        if (!b.checked) b.disabled = n >= SITE.pickCount;
      });
      refreshIcons();
      if (n === SITE.pickCount) clearError('fSpeakersErr');
    }
    boxes.forEach(b => {
      if (b.disabled) b.dataset.full = '1';
      b.addEventListener('change', updatePick);
    });
    updatePick();

    // 전체 동의
    const agreeAll = $('#agreeAll');
    const consents = $$('.consent input[type="checkbox"]:not(#agreeAll)', form);
    agreeAll.addEventListener('change', () => { consents.forEach(c => { c.checked = agreeAll.checked; }); clearError('fAgreeErr'); });
    consents.forEach(c => c.addEventListener('change', () => { agreeAll.checked = consents.every(x => x.checked); if (c.required && c.checked) clearError('fAgreeErr'); }));

    // 입력하면 오류 지우기
    form.addEventListener('input', e => {
      const t = e.target;
      if (t.id && $(`#${t.id}Err`)) clearError(`${t.id}Err`, t);
    });
    form.addEventListener('change', e => {
      if (e.target.name === 'stage') clearError('fStageErr');
      if (e.target.name === 'region') clearError('fRegionErr', e.target);
    });

    function showError(id, el) {
      const err = $(`#${id}`);
      if (err) err.classList.add('show');
      if (el) el.setAttribute('aria-invalid', 'true');
    }
    function clearError(id, el) {
      const err = $(`#${id}`);
      if (err) err.classList.remove('show');
      if (el) el.removeAttribute('aria-invalid');
    }

    form.addEventListener('submit', async e => {
      e.preventDefault();
      const errors = [];
      const first = { el: null };
      const mark = (ok, id, el, label) => {
        if (ok) { clearError(id, el); return; }
        showError(id, el); errors.push(label); if (!first.el) first.el = el || $(`#${id}`);
      };

      mark(name.value.trim().length >= 2, 'fNameErr', name, '이름');
      mark(isValidPhone(phone.value.trim()), 'fPhoneErr', phone, '휴대폰');
      mark(!!industry.value, 'fIndustryErr', industry, '업종');
      if (industry.value.startsWith('기타')) mark(industryEtc.value.trim().length >= 1, 'fIndustryEtcErr', industryEtc, '업종 직접 입력');
      const stage = form.querySelector('input[name="stage"]:checked');
      mark(!!stage, 'fStageErr', null, '창업 단계');
      const region = $('#fRegion'), district = $('#fDistrict');
      mark(!!region.value, 'fRegionErr', region, '시 · 도');
      mark(district.value.trim().length >= 1, 'fDistrictErr', district, '시 · 군 · 구');
      const picked = boxes.filter(b => b.checked).map(b => Number(b.value));
      mark(picked.length === SITE.pickCount, 'fSpeakersErr', null, '상담받을 강사 3명');
      mark(depositor.value.trim().length >= 1, 'fDepositorErr', depositor, '입금자명');
      const agreePrivacy = form.querySelector('input[name="agreePrivacy"]').checked;
      const agreeThird = form.querySelector('input[name="agreeThird"]').checked;
      mark(agreePrivacy && agreeThird, 'fAgreeErr', null, '필수 동의');

      if (errors.length) {
        summary.textContent = `아직 채우지 않은 항목이 있어요: ${errors.join(', ')}`;
        summary.classList.add('show');
        const target = first.el || summary;
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (target.focus) setTimeout(() => target.focus({ preventScroll: true }), 300);
        return;
      }
      summary.classList.remove('show');

      // 제출 직전 정원 · 중복 다시 확인
      const counts = await getCounts(ev.id);
      const phoneVal = phone.value.trim();
      if (counts.phones.includes(phoneVal)) {
        summary.textContent = '이 휴대폰 번호로 이미 신청이 접수돼 있어요. 내용을 바꾸려면 문의처로 연락 주세요.';
        summary.classList.add('show');
        summary.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      const nowWaitlist = waitlist || counts.applied >= ev.capacity;
      const fullNow = picked.filter(id => (counts.bySpeaker[id] || 0) >= SITE.perSpeakerMax);
      if (!nowWaitlist && fullNow.length) {
        summary.textContent = `방금 ${fullNow.map(id => speakerById(id).name).join(', ')} 강사의 상담 자리가 마감됐어요. 다른 강사를 골라 주세요.`;
        summary.classList.add('show');
        summary.scrollIntoView({ behavior: 'smooth', block: 'center' });
        fullNow.forEach(id => { const b = boxes.find(x => Number(x.value) === id); if (b) { b.checked = false; b.disabled = true; b.dataset.full = '1'; } });
        updatePick();
        return;
      }

      const btn = $('#submitBtn');
      btn.disabled = true; btn.textContent = '접수하고 있어요…';

      const record = {
        id: uid(),
        eventId: ev.id,
        eventTitle: ev.title,
        createdAt: new Date().toISOString(),
        status: nowWaitlist ? 'waitlist' : 'applied',
        payment: 'pending',
        name: name.value.trim(),
        phone: phoneVal,
        industry: industry.value.startsWith('기타') ? `기타: ${industryEtc.value.trim()}` : industry.value,
        stage: stage.value,
        stageLabel: STAGES.find(s => s.value === stage.value).label,
        region: region.value,
        district: district.value.trim(),
        speakers: picked,
        speakerNames: picked.map(id => speakerById(id).name),
        question: question.value.trim(),
        depositor: depositor.value.trim(),
        agreePrivacy, agreeThird,
        agreeMarketing: form.querySelector('input[name="agreeMarketing"]').checked,
        userAgent: navigator.userAgent
      };

      try {
        await Storage.saveApplication(record);
        try { sessionStorage.setItem('ceo101.lastApplication', JSON.stringify(record)); } catch (e2) { /* 저장소를 못 써도 진행 */ }
        go(`#/apply/${ev.id}/done/${record.id}`);
      } catch (err) {
        btn.disabled = false; btn.textContent = nowWaitlist ? '대기 신청하기' : '신청서 제출하기';
        summary.textContent = '저장하는 중 문제가 생겼어요. 잠시 뒤 다시 눌러 주세요. 계속 안 되면 문의처로 연락 주세요.';
        summary.classList.add('show');
      }
    });
  }

  /* ---------- 페이지: 신청 완료 ---------- */
  async function pageApplyDone(id, appId) {
    const ev = eventById(id);
    if (!ev) return pageNotFound();
    let rec = appId ? await Storage.getApplication(appId) : null;
    if (!rec) {
      try { rec = JSON.parse(sessionStorage.getItem('ceo101.lastApplication')); } catch (e) { rec = null; }
    }
    const waitlist = rec && rec.status === 'waitlist';
    const bank = SITE.bank;
    const shareHash = `#/apply/${ev.id}`;
    return `
      <div class="container done-page">
        <div class="done-head">
          <span class="icon-circle icon-circle-blue">${icon('check')}</span>
          <h1>${waitlist ? '대기 신청이 접수됐어요.' : '신청이 접수됐어요.'}</h1>
          <p>${waitlist
            ? '자리가 나면 대기 순서대로 문자로 알려 드려요. 그때 입금 안내를 함께 보내요.'
            : '24시간 안에 입금하면 참석이 확정됩니다.'}</p>
        </div>

        ${waitlist ? `
        <div class="card card-light account-card">
          <p class="bank">대기 번호</p>
          <p class="num">${rec ? esc(rec.id.slice(-4)) : '접수'}</p>
          <p class="holder">지금은 입금하지 않아도 돼요. 자리가 나면 아래 계좌로 입금 안내를 드려요.</p>
          <p class="depositor">${esc(bank.name)} ${esc(bank.account)} · 예금주 ${esc(bank.holder)}</p>
        </div>` : `
        <div class="card card-light account-card">
          <p class="bank">${esc(bank.name)}</p>
          <p class="num" id="accountNumber">${esc(bank.account)}</p>
          <p class="holder">예금주 ${esc(bank.holder)}</p>
          <span class="amount">${bank.amount.toLocaleString('ko-KR')}원</span>
          ${rec ? `<p class="depositor">입금자명 <b>${esc(rec.depositor)}</b>으로 보내 주세요</p>` : ''}
          <button class="btn btn-navy" type="button" data-action="copy" data-copy="${esc(bank.account)}" data-done="계좌번호를 복사했어요">${icon('copy')} 계좌번호 복사</button>
        </div>`}

        <ol class="done-steps" aria-label="다음 단계">
          ${waitlist ? `
            <li><span class="n">1</span><span><b>대기 접수 완료</b><span>지금 단계예요. 취소하려면 문의처로 연락 주세요.</span></span></li>
            <li><span class="n">2</span><span><b>자리가 나면 문자 안내</b><span>대기 순서대로 연락드리고, 24시간 안에 입금하면 확정돼요.</span></span></li>
            <li><span class="n">3</span><span><b>참석 확정 · 장소 안내</b><span>장소는 1월 5일까지 확정해서 문자로 알려 드려요.</span></span></li>
          ` : `
            <li><span class="n">1</span><span><b>24시간 안에 1만 원 입금</b><span>입금자명이 신청 이름과 같아야 확인이 빨라요.</span></span></li>
            <li><span class="n">2</span><span><b>참석 확정 문자</b><span>입금이 확인되면 확정 문자를 보내 드려요. 보통 당일 안에 보내요.</span></span></li>
            <li><span class="n">3</span><span><b>장소 안내 문자 (1월 5일까지)</b><span>신청자 지역을 반영해 확정하고, 주차 안내도 함께 보내요.</span></span></li>
          `}
        </ol>

        <div class="done-actions">
          <button class="btn btn-outline" type="button" data-action="share" data-hash="${shareHash}">${icon('share-2')} 카카오톡 공유</button>
          <a class="btn btn-primary" href="#/">메인으로 돌아가기</a>
        </div>

        <section class="read-next" aria-labelledby="readNext">
          <h2 id="readNext">강연 전에 읽어 보세요</h2>
          <p class="text-muted">${rec && rec.speakers && rec.speakers.length ? '고르신 강사들이 사장이 되며 넘어졌던 이야기예요.' : '강사들이 사장이 되며 넘어졌던 이야기예요.'}</p>
          <div class="grid grid-3">
            ${(rec && rec.speakers && rec.speakers.length ? rec.speakers : SPEAKERS.slice(0, 3).map(s => s.id)).slice(0, 3).map(sid => storyCard(storyBySlug(`story${sid}`))).join('')}
          </div>
        </section>

        ${rec ? `
        <div class="card done-summary">
          <h2 style="font-size:18px;margin-bottom:14px">신청 내용</h2>
          <dl>
            <dt>접수 번호</dt><dd>${esc(rec.id)}</dd>
            <dt>이름</dt><dd>${esc(rec.name)}</dd>
            <dt>휴대폰</dt><dd>${esc(rec.phone)}</dd>
            <dt>업종</dt><dd>${esc(rec.industry)}</dd>
            <dt>창업 단계</dt><dd>${esc(rec.stageLabel)}</dd>
            <dt>지역</dt><dd>${esc(rec.region)} ${esc(rec.district)}</dd>
            <dt>상담 강사</dt><dd>${esc(rec.speakerNames.join(', '))}</dd>
            ${rec.question ? `<dt>사전 질문</dt><dd style="font-weight:500">${esc(rec.question)}</dd>` : ''}
            <dt>접수 시각</dt><dd>${fmtDateTime(rec.createdAt)}</dd>
          </dl>
          <p class="text-muted mt-16" style="font-size:14px">내용을 바꾸거나 취소하려면 문의처로 연락 주세요. 환불은 <a href="#/refund">환불 규정</a>을 따라요.</p>
        </div>` : ''}
      </div>`;
  }

  /* ---------- 페이지: 성장이야기 ---------- */
  async function pageStories(typeKey) {
    const type = STORY_TYPES.some(t => t.key === typeKey) ? typeKey : 'all';
    const list = sortedStories(allStories().filter(s => type === 'all' || s.type === type));
    const emptyMsg = {
      review: { h: '행사 후기는 1회가 끝난 뒤 올라와요', p: '2027년 1월 7일 강연이 끝나면 현장 사진과 참석자 이야기를 정리해서 올릴게요.' },
      interview: { h: '사장님 인터뷰를 준비하고 있어요', p: '1회 참석 사장님 중 희망하는 분을 찾아가 오픈 뒤 이야기를 들을 예정이에요.' }
    };
    return `
      <div class="container">
        <div class="page-head">
          ${breadcrumb([{ label: '홈', href: '#/' }, { label: '성장이야기' }])}
          <h1 class="page-title">성장이야기</h1>
          <p class="page-desc">우리가 왜 모였는지, 강사 5인이 사장이 되며 어디서 넘어졌는지, 그리고 강연 이야기를 모아요.</p>
          <nav class="tabs" aria-label="글 유형">
            ${STORY_TYPES.map(t => `<a class="tab" href="#/stories${t.key === 'all' ? '' : `/type/${t.key}`}" ${t.key === type ? 'aria-current="true"' : ''}>${esc(t.label)}</a>`).join('')}
          </nav>
        </div>
      </div>
      <section class="section" style="padding-top:24px">
        <div class="container">
          ${list.length
            ? `<div class="grid grid-3">${list.map(storyCard).join('')}</div>`
            : `<div class="empty"><h3>${esc(emptyMsg[type].h)}</h3><p>${esc(emptyMsg[type].p)}</p><a class="btn btn-primary mt-24" href="#/apply/1/form">1회 신청하기</a></div>`}
        </div>
      </section>`;
  }

  async function pageStoryDetail(slug) {
    const story = storyBySlug(slug);
    if (!story) return pageNotFound();
    const sp = speakerById(story.speakerId);
    const ev = EVENTS[0];
    const counts = await getCounts(ev.id);
    const status = eventStatus(ev, counts);
    const others = sortedStories(allStories().filter(s => s.slug !== slug)).slice(0, 3);
    const st = story.story || null;
    return `
      <div class="container">
        <article class="article">
          <header class="article-head">
            ${breadcrumb([{ label: '홈', href: '#/' }, { label: '성장이야기', href: '#/stories' }, { label: story.typeLabel, href: `#/stories/type/${story.type}` }])}
            <div class="type"><span class="badge badge-soft">${esc(story.typeLabel)}</span> <span class="badge badge-outline">${esc(story.series)}</span></div>
            <h1 class="article-title">${esc(story.title)}</h1>
            <div class="article-meta">
              ${sp ? `<span class="photo photo-round avatar" aria-hidden="true"><span class="ph">${icon(sp.icon)}</span><img src="${sp.photo}" alt="" onerror="this.remove()"></span>
              <span><b class="text-navy">${esc(sp.name)}</b> · ${esc(sp.title)}</span>` : ''}
              <span>${fmtDate(story.date)}</span>
            </div>
          </header>
          ${sp ? `
          <div class="article-band">
            <span class="icon-circle">${icon(sp.icon)}</span>
            <p><b>${sp.num} ${esc(sp.fieldShort)} 강연 · ${esc(sp.topic)}</b><br><span class="text-muted" style="font-size:14px">참석자 전원 제공 양식: ${esc(sp.form)}</span></p>
          </div>` : ''}
          ${story.type === 'brand' ? `<p class="article-slogan">${BRAND.summary.map(l => `<span>${esc(l)}</span>`).join('')}</p>` : ''}
          ${st ? `<div class="article-body"><div class="sp-story-grid sp-story-grid-1">${storyBlocks(st)}</div></div>` : `
          <div class="article-body">
            ${story.body.map(p => `<p>${esc(p)}</p>`).join('')}
          </div>`}
          ${story.type === 'brand' ? `<div class="actions" style="justify-content:center;margin-top:8px"><a class="btn btn-outline" href="#/about/what">소개 페이지에서 읽기 ${icon('arrow-right')}</a></div>` : ''}
          ${sp ? `
          <div class="card author-card">
            ${photoBox(sp)}
            <div>
              <div class="name">${esc(sp.name)}</div>
              <div class="title">${esc(sp.title)}</div>
              <div class="text-muted mt-8" style="font-size:14px">${sp.num} ${esc(sp.fieldShort)} · “${esc(storyOf(sp.id).quote)}”</div>
            </div>
            <a class="btn btn-outline btn-sm go" href="#/speakers/${sp.id}">강사 소개</a>
          </div>` : ''}
          <div class="card card-navy article-cta">
            <h3>${sp ? `${esc(sp.name)} 강사를 테이블에서 만나요` : '오너 클래스 1회에서 만나요'}</h3>
            <p>${esc(ev.dateText)} ${esc(ev.timeText)} · ${esc(ev.place)} · 참가비 ${esc(ev.feeText)}</p>
            ${status === 'closed'
              ? `<a class="btn btn-white btn-lg" href="#/apply">다음 회차 알림 받기</a>`
              : `<a class="btn btn-white btn-lg" href="#/apply/${ev.id}/form">${status === 'full' ? '1회 대기 신청하기' : '1회 신청하기'}</a>`}
          </div>
        </article>
        <section class="section" aria-labelledby="otherTitle">
          <div class="section-head section-head-row">
            <h2 class="section-title" id="otherTitle" style="font-size:22px">다른 글</h2>
            <a class="more" href="#/stories">전체 보기 ${icon('chevron-right')}</a>
          </div>
          <div class="grid grid-3">${others.map(storyCard).join('')}</div>
        </section>
      </div>`;
  }

  /* ---------- 페이지: 공지사항 ---------- */
  function pageNotices(typeKey) {
    const type = NOTICE_TYPES.some(t => t.key === typeKey) ? typeKey : 'all';
    const list = sortedNotices(NOTICES.filter(n => type === 'all' || n.type === type));
    return `
      <div class="container">
        <div class="page-head">
          ${breadcrumb([{ label: '홈', href: '#/' }, { label: '공지사항' }])}
          <h1 class="page-title">공지사항</h1>
          <p class="page-desc">접수 · 장소 · 입금처럼 참석 전에 꼭 알아야 할 안내를 올려요. 중요한 안내는 신청서에 적어 주신 번호로 문자도 보내 드려요.</p>
          <nav class="tabs" aria-label="공지 유형">
            ${NOTICE_TYPES.map(t => `<a class="tab" href="#/notices${t.key === 'all' ? '' : `/type/${t.key}`}" ${t.key === type ? 'aria-current="true"' : ''}>${esc(t.label)}</a>`).join('')}
          </nav>
        </div>
      </div>
      <section class="section" style="padding-top:24px">
        <div class="container">
          ${list.length
            ? `<ul class="notice-list">
                ${list.map(n => `
                  <li class="notice-item ${n.pinned ? 'pinned' : ''}">
                    <a href="#/notices/${n.slug}">
                      <div class="meta">
                        ${n.pinned ? `<span class="pin">${icon('pin')} 고정</span>` : ''}
                        <span class="badge badge-soft">${esc(n.typeLabel)}</span>
                        <span>${fmtDate(n.date)}</span>
                      </div>
                      <h3>${esc(n.title)}</h3>
                      <p class="summary">${esc(n.summary)}</p>
                      <span class="go" aria-hidden="true">${icon('chevron-right')}</span>
                    </a>
                  </li>`).join('')}
              </ul>`
            : `<div class="empty"><h3>아직 올라온 공지가 없어요</h3><p>새 안내가 생기면 여기에 올릴게요.</p><a class="btn btn-outline mt-24" href="#/notices">전체 공지 보기</a></div>`}
        </div>
      </section>`;
  }

  async function pageNoticeDetail(slug) {
    const n = noticeBySlug(slug);
    if (!n) return pageNotFound();
    const all = sortedNotices();
    const idx = all.findIndex(x => x.slug === slug);
    const prev = all[idx + 1]; // 목록에서 아래쪽(이전 글)
    const next = all[idx - 1]; // 목록에서 위쪽(다음 글)
    const ev = EVENTS[0];
    const counts = await getCounts(ev.id);
    const status = eventStatus(ev, counts);
    return `
      <div class="container">
        <article class="article">
          <header class="article-head">
            ${breadcrumb([{ label: '홈', href: '#/' }, { label: '공지사항', href: '#/notices' }, { label: n.typeLabel, href: `#/notices/type/${n.type}` }])}
            <div class="type">
              ${n.pinned ? `<span class="badge badge-navy">${icon('pin')} 고정</span> ` : ''}<span class="badge badge-soft">${esc(n.typeLabel)}</span>
            </div>
            <h1 class="article-title">${esc(n.title)}</h1>
            <div class="article-meta">
              <span><b class="text-navy">오너 클래스 운영팀</b></span>
              <span>${fmtDate(n.date)}</span>
            </div>
          </header>
          <div class="article-body">
            ${n.body.map(p => `<p>${esc(p)}</p>`).join('')}
          </div>
          <div class="notice-actions">
            ${n.link ? `<a class="btn btn-primary" href="${esc(n.link.href)}">${esc(n.link.label)}</a>` : ''}
            <a class="btn btn-outline" href="#/notices">목록으로</a>
          </div>
          <nav class="notice-nav" aria-label="이전 · 다음 공지">
            ${prev ? `<a class="prev" href="#/notices/${prev.slug}"><span class="k">${icon('chevron-left')} 이전 글</span><span class="v">${esc(prev.title)}</span></a>` : '<span></span>'}
            ${next ? `<a class="next" href="#/notices/${next.slug}"><span class="k">다음 글 ${icon('chevron-right')}</span><span class="v">${esc(next.title)}</span></a>` : ''}
          </nav>
          <div class="card card-navy article-cta">
            <h3>오너 클래스 1회에서 만나요</h3>
            <p>${esc(ev.dateText)} ${esc(ev.timeText)} · ${esc(ev.place)} · 참가비 ${esc(ev.feeText)}</p>
            ${status === 'closed'
              ? `<a class="btn btn-white btn-lg" href="#/apply">다음 회차 알림 받기</a>`
              : `<a class="btn btn-white btn-lg" href="#/apply/${ev.id}/form">${status === 'full' ? '1회 대기 신청하기' : '1회 신청하기'}</a>`}
          </div>
        </article>
      </div>`;
  }

  /* ---------- 정책 페이지 ---------- */
  function pagePrivacy() {
    return `
      <div class="container policy-page">
        <div class="page-head">
          ${breadcrumb([{ label: '홈', href: '#/' }, { label: '개인정보처리방침' }])}
          <h1 class="page-title">개인정보처리방침</h1>
          <p class="lead">오너 클래스는 강연 신청과 운영에 꼭 필요한 정보만 받고, 그 목적에만 써요. 시행일 2026년 12월 12일.</p>
        </div>
        ${PRIVACY_POLICY.map(p => `
          <section class="policy-section">
            <h2>${esc(p.title)}</h2>
            <ul class="policy-sub">${p.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>
          </section>`).join('')}
        <section class="policy-section">
          <h2>7. 문의</h2>
          <ul class="policy-sub">
            <li>카카오톡 채널: ${esc(SITE.contact.kakaoChannel)}</li>
            <li>이메일: <a href="mailto:${esc(SITE.contact.email)}">${esc(SITE.contact.email)}</a></li>
            <li>운영 시간: ${esc(SITE.contact.hours)}</li>
          </ul>
        </section>
      </div>`;
  }

  function pageRefund() {
    return `
      <div class="container policy-page">
        <div class="page-head">
          ${breadcrumb([{ label: '홈', href: '#/' }, { label: '환불 규정' }])}
          <h1 class="page-title">환불 규정</h1>
          <p class="lead">참가비 1만 원은 노쇼를 막기 위한 비용이에요. 아래 기준으로 돌려 드려요.</p>
        </div>
        <section class="policy-section">
          <ul class="policy-list">
            ${REFUND_POLICY.map(r => `<li><b>${esc(r.title)}</b><p>${esc(r.desc)}</p></li>`).join('')}
          </ul>
        </section>
        <section class="policy-section">
          <h2>환불 요청 방법</h2>
          <ul class="policy-sub">
            <li>카카오톡 채널 "${esc(SITE.contact.kakaoChannel)}" 또는 이메일 <a href="mailto:${esc(SITE.contact.email)}">${esc(SITE.contact.email)}</a>로 이름, 휴대폰 번호, 환불받을 계좌를 보내 주세요.</li>
            <li>영업일 기준 3일 안에 입금해요. 입금 수수료는 주최 측이 부담해요.</li>
          </ul>
        </section>
      </div>`;
  }

  /* ---------- 관리(테스트)용: 이 브라우저에 저장된 신청 보기 ---------- */
  async function pageAdmin() {
    const apps = await Storage.listApplications();
    const notify = await Storage.listNotifyRequests();
    const rows = apps.slice().reverse().map(r => `
      <tr>
        <td>${fmtDateTime(r.createdAt)}</td>
        <td>${r.status === 'waitlist' ? '<span class="badge badge-closing">대기</span>' : '<span class="badge badge-open">신청</span>'}</td>
        <td>${esc(r.name)}</td><td>${esc(r.phone)}</td><td>${esc(r.industry)}</td><td>${esc(r.stageLabel)}</td>
        <td>${esc(r.region)} ${esc(r.district)}</td><td>${esc((r.speakerNames || []).join(', '))}</td>
        <td>${esc(r.depositor)}</td><td>${esc(r.question || '')}</td><td>${r.agreeMarketing ? 'O' : '-'}</td>
      </tr>`).join('');
    return `
      <div class="container" style="padding:40px 20px 80px">
        <h1 class="page-title">신청 데이터 (이 브라우저)</h1>
        <p class="page-desc">${USE_GFORM
          ? '지금은 구글 폼으로 접수하고 있어서 새 신청은 구글 폼의 응답 시트에 쌓여요. 여기에는 구글 폼 연결 전에 이 브라우저에서 테스트로 넣은 데이터만 남아 있어요.'
          : '지금은 브라우저 안에만 저장돼요. 구글 시트나 서버와 연결하면 이 화면 대신 그쪽에서 보게 돼요.'} 이 주소는 메뉴에 노출되지 않아요.</p>
        <div class="actions mt-24">
          <button class="btn btn-navy" type="button" data-action="export-csv">${icon('file-text')} CSV 내려받기</button>
          <button class="btn btn-outline" type="button" data-action="copy-csv">${icon('copy')} CSV 복사 (시트에 붙여넣기)</button>
          <button class="btn btn-outline" type="button" data-action="clear-data">${icon('x')} 이 브라우저 데이터 지우기</button>
          <a class="btn btn-ghost" href="#/">메인으로</a>
        </div>
        <h2 class="block-title mt-40">신청서 ${apps.length}건</h2>
        <div class="table-wrap">
          <table class="admin-table">
            <thead><tr><th>접수 시각</th><th>상태</th><th>이름</th><th>휴대폰</th><th>업종</th><th>단계</th><th>지역</th><th>상담 강사</th><th>입금자명</th><th>사전 질문</th><th>안내 동의</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="11" class="text-muted">아직 신청이 없어요.</td></tr>'}</tbody>
          </table>
        </div>
        <h2 class="block-title mt-40">2회 알림 신청 ${notify.length}건</h2>
        <div class="table-wrap">
          <table class="admin-table">
            <thead><tr><th>신청 시각</th><th>이름</th><th>휴대폰</th></tr></thead>
            <tbody>${notify.slice().reverse().map(n => `<tr><td>${fmtDateTime(n.createdAt)}</td><td>${esc(n.name || '-')}</td><td>${esc(n.phone)}</td></tr>`).join('') || '<tr><td colspan="3" class="text-muted">아직 신청이 없어요.</td></tr>'}</tbody>
          </table>
        </div>
      </div>`;
  }

  function pageNotFound() {
    return `
      <div class="container notfound">
        <h1>페이지를 찾을 수 없어요</h1>
        <p>주소가 바뀌었거나 잘못 들어온 것 같아요.</p>
        <div class="actions" style="justify-content:center">
          <a class="btn btn-primary" href="#/">메인으로</a>
          <a class="btn btn-outline" href="#/apply/1">1회 강연 보기</a>
        </div>
      </div>`;
  }

  /* ---------- 라우터 ---------- */
  // 주소 형식: slash(#/apply/1/form) 와 dash(#apply-1-form) 둘 다 읽어요.
  // claude.ai 아티팩트처럼 슬래시 해시를 쓸 수 없는 호스트에서는 dash 로 링크를 써요.
  const DASH_HASH = (() => {
    const style = (typeof SITE !== 'undefined' && SITE.hashStyle) || 'auto';
    if (style === 'dash') return true;
    if (style === 'slash') return false;
    return /claude|anthropic/i.test(location.hostname) || (window.top !== window.self && !/^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname));
  })();

  function parseHash() {
    const raw = location.hash.replace(/^#/, '');
    const [pathPart, queryPart] = raw.split('?');
    let parts;
    if (pathPart.startsWith('/')) parts = pathPart.split('/').filter(Boolean);
    else parts = pathPart.split('-').filter(Boolean);
    const query = {};
    try { new URLSearchParams(queryPart || '').forEach((v, k) => { query[k] = v; }); } catch (e) { /* ignore */ }
    return { parts, query };
  }
  /** 내부 slash 경로("#/apply/1/form")를 현재 호스트에 맞는 해시로 바꿔요. */
  function hashFor(path) {
    if (!DASH_HASH) return path;
    const parts = path.replace(/^#/, '').split('/').filter(Boolean);
    return '#' + (parts.length ? parts.join('-') : 'home');
  }
  function go(path) { location.hash = hashFor(path); }
  function rewriteLinks(root) {
    // 구글 폼 접수 중이면 신청서로 가는 링크를 모두 구글 폼(새 탭)으로 바꿔요
    if (USE_GFORM) $$('a[href^="#/apply/"][href$="/form"]', root).forEach(linkToGform);
    if (!DASH_HASH) return;
    $$('a[href^="#/"]', root).forEach(a => { a.setAttribute('href', hashFor(a.getAttribute('href'))); });
  }

  const TITLES = {
    home: '오너 클래스 | 사장님이 되면 바로 부딪히는 5가지',
    about: '오너 클래스는 왜 시작했나요? | 오너 클래스',
    apply: '교육신청 | 오너 클래스',
    stories: '성장이야기 | 오너 클래스',
    notices: '공지사항 | 오너 클래스',
    privacy: '개인정보처리방침 | 오너 클래스',
    refund: '환불 규정 | 오너 클래스'
  };

  let renderSeq = 0;
  async function render() {
    const seq = ++renderSeq;
    const { parts, query } = parseHash();
    const main = $('#main');
    let html = '';
    let nav = '';
    let title = TITLES.home;
    let hideBar = false;
    let after = null;
    let scrollTo = null;
    let meta = { title: SHARE.title, desc: SHARE.text, image: siteUrl('img/og-image.png') };

    try {
      if (parts.length === 0 || parts[0] === 'home') {
        html = await pageHome(); nav = ''; title = TITLES.home;
      } else if (parts[0] === 'about') {
        html = await pageAbout(); nav = 'about'; title = TITLES.about; scrollTo = parts[1] || null;
        meta = { title: TITLES.about, desc: BRAND.intro30s, image: siteUrl('img/og-image.png') };
      } else if (parts[0] === 'speakers' && parts[1]) {
        const sp = speakerById(parts[1]);
        html = await pageSpeaker(parts[1]); nav = 'about'; title = sp ? `${sp.name} · ${sp.field} | 오너 클래스` : TITLES.about;
        if (sp) {
          const st = storyOf(sp.id);
          meta = {
            title, desc: st ? `“${st.quote}” ${firstSentence(st.struggle)}` : sp.intro, image: siteUrl(sp.photo.split('?')[0]),
            ld: { '@context': 'https://schema.org', '@type': 'Person', name: sp.name, jobTitle: sp.title, worksFor: { '@type': 'Organization', name: SITE.name }, description: st ? `${st.quote} ${firstSentence(st.struggle)}` : sp.intro, image: siteUrl(sp.photo.split('?')[0]), url: siteUrl(`#/speakers/${sp.id}`) }
          };
        }
      } else if (parts[0] === 'apply') {
        nav = 'apply'; title = TITLES.apply;
        if (!parts[1]) html = await pageApplyList();
        else if (!parts[2]) { html = await pageEventDetail(parts[1]); title = '오너 클래스 1회 상세 | 오너 클래스'; }
        else if (parts[2] === 'form') { html = await pageApplyForm(parts[1], query.speaker); title = '신청서 | 오너 클래스'; hideBar = true; after = bindApplyForm; }
        else if (parts[2] === 'done') { html = await pageApplyDone(parts[1], parts[3]); title = '신청 완료 | 오너 클래스'; hideBar = true; }
        else html = pageNotFound();
      } else if (parts[0] === 'stories') {
        nav = 'stories'; title = TITLES.stories;
        if (!parts[1]) html = await pageStories('all');
        else if (parts[1] === 'type') html = await pageStories(parts[2]);
        else {
          const s = storyBySlug(parts[1]); html = await pageStoryDetail(parts[1]);
          if (s) {
            title = `${s.title} | 오너 클래스`;
            const au = speakerById(s.speakerId);
            meta = {
              title, desc: s.summary, image: thumbOf(s.slug) ? siteUrl(thumbOf(s.slug).src.split('?')[0]) : au ? siteUrl(au.photo.split('?')[0]) : siteUrl('img/og-image.png'),
              ld: { '@context': 'https://schema.org', '@type': 'Article', headline: s.title, description: s.summary, datePublished: s.date, author: { '@type': au ? 'Person' : 'Organization', name: au ? au.name : SITE.name }, publisher: { '@type': 'Organization', name: SITE.name }, url: siteUrl(`#/stories/${s.slug}`) }
            };
          }
        }
      } else if (parts[0] === 'notices') {
        nav = 'notices'; title = TITLES.notices;
        if (!parts[1]) html = pageNotices('all');
        else if (parts[1] === 'type') html = pageNotices(parts[2]);
        else { const n = noticeBySlug(parts[1]); html = await pageNoticeDetail(parts[1]); if (n) title = `${n.title} | 오너 클래스`; }
      } else if (parts[0] === 'privacy') {
        html = pagePrivacy(); title = TITLES.privacy;
      } else if (parts[0] === 'refund') {
        html = pageRefund(); title = TITLES.refund;
      } else if (parts[0] === 'admin') {
        html = await pageAdmin(); title = '신청 데이터 | 오너 클래스'; hideBar = true;
      } else {
        html = pageNotFound(); title = '페이지를 찾을 수 없어요 | 오너 클래스';
      }
    } catch (err) {
      console.error(err);
      html = pageNotFound();
    }

    if (seq !== renderSeq) return; // 더 최근 렌더가 있으면 버려요
    main.innerHTML = html;
    document.title = title;
    setMeta(meta);
    initReveal(main);
    document.body.dataset.hideBar = hideBar ? 'true' : 'false';
    $$('[data-nav]').forEach(a => {
      if (a.dataset.nav === nav) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    rewriteLinks(main);
    closeMobileMenu();
    refreshIcons();
    if (after) after();
    await updateMobileBar();

    // 스크롤 위치: #/about/speakers 처럼 섹션이 있으면 거기로, 아니면 맨 위로
    const target = scrollTo ? document.getElementById(scrollTo) : null;
    if (target) {
      const top = target.getBoundingClientRect().top + window.scrollY - 72;
      window.scrollTo(0, Math.max(0, top));
    } else {
      // 이전 화면의 부드러운 스크롤이 남아 있어도 맨 위로 확실히 올려요
      const root = document.documentElement;
      root.style.scrollBehavior = 'auto';
      window.scrollTo(0, 0);
      root.style.scrollBehavior = '';
    }
  }

  async function updateMobileBar() {
    const ev = EVENTS[0];
    const counts = await getCounts(ev.id);
    const status = eventStatus(ev, counts);
    const text = $('#mobileBarText');
    const btn = $('#mobileBarBtn');
    const left = seatsLeft(ev, counts);
    if (status === 'closed') {
      text.innerHTML = `신청이 마감됐어요<small>다음 회차 알림을 받아 보세요</small>`;
      btn.textContent = '알림 받기'; btn.href = '#/apply';
    } else if (status === 'full') {
      text.innerHTML = `정원 마감<small>대기 신청 접수 중</small>`;
      btn.textContent = '대기 신청'; btn.href = `#/apply/${ev.id}/form`;
    } else {
      text.innerHTML = `${seatsText(ev, counts)}<small>${esc(ev.dateShort)} · 참가비 ${esc(ev.feeText)}</small>`;
      btn.textContent = '신청하기'; btn.href = `#/apply/${ev.id}/form`;
    }
    if (USE_GFORM && status !== 'closed') linkToGform(btn);
    else { btn.removeAttribute('target'); btn.removeAttribute('rel'); }
  }

  /* ---------- 공유 ---------- */
  const SHARE = {
    title: '오너 클래스 1회 | 사장님이 되면 바로 부딪히는 5가지',
    text: '세무·노무·마케팅·콘텐츠·청소 전문가 5인이 오픈 준비부터 첫 신고까지. 2027년 1월 7일(목) 오후 2시, 참가비 1만 원.'
  };
  async function share(hash) {
    const url = siteUrl(hash || '#/');
    if (window.Kakao && window.Kakao.isInitialized && window.Kakao.isInitialized() && window.Kakao.Share) {
      window.Kakao.Share.sendDefault({
        objectType: 'feed',
        content: { title: SHARE.title, description: SHARE.text, imageUrl: siteUrl('img/og-image.png'), link: { mobileWebUrl: url, webUrl: url } },
        buttons: [{ title: '신청하기', link: { mobileWebUrl: siteUrl('#/apply/1/form'), webUrl: siteUrl('#/apply/1/form') } }]
      });
      return;
    }
    if (navigator.share) {
      try { await navigator.share({ title: SHARE.title, text: SHARE.text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    const ok = await copyText(`${SHARE.title}\n${SHARE.text}\n${url}`);
    toast(ok ? '링크를 복사했어요. 카카오톡에 붙여 넣어 주세요.' : '복사가 안 됐어요. 주소창의 링크를 직접 복사해 주세요.');
  }

  function loadKakaoSdk() {
    if (!SITE.kakaoJsKey) return;
    const s = document.createElement('script');
    s.src = 'https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js';
    s.crossOrigin = 'anonymous';
    s.onload = () => { try { window.Kakao.init(SITE.kakaoJsKey); } catch (e) { console.warn(e); } };
    document.head.appendChild(s);
  }

  /* ---------- 모바일 메뉴 ---------- */
  function closeMobileMenu() {
    const menu = $('#mobileMenu'), btn = $('.menu-toggle');
    if (!menu || menu.hidden) return;
    menu.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-label', '메뉴 열기');
    btn.innerHTML = icon('menu');
    refreshIcons();
  }
  function toggleMobileMenu() {
    const menu = $('#mobileMenu'), btn = $('.menu-toggle');
    const open = menu.hidden;
    menu.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
    btn.innerHTML = icon(open ? 'x' : 'menu');
    refreshIcons();
    if (open) { const first = menu.querySelector('a'); if (first) first.focus(); }
  }

  /* ---------- 전역 이벤트 ---------- */
  function csvText(apps, sep = ',') {
    const head = ['접수번호', '접수시각', '상태', '이름', '휴대폰', '업종', '창업단계', '시도', '시군구', '상담강사', '사전질문', '입금자명', '개인정보동의', '제3자제공동의', '안내문자동의'];
    const lines = [head.join(sep)].concat(apps.map(r => [
      r.id, fmtDateTime(r.createdAt), r.status === 'waitlist' ? '대기' : '신청', r.name, r.phone, r.industry, r.stageLabel, r.region, r.district,
      (r.speakerNames || []).join(' / '), r.question || '', r.depositor, r.agreePrivacy ? 'Y' : 'N', r.agreeThird ? 'Y' : 'N', r.agreeMarketing ? 'Y' : 'N'
    ].map(v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(sep)));
    return lines.join('\r\n');
  }
  function exportCsv(apps) {
    const blob = new Blob(['﻿' + csvText(apps)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ceo101-applications-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  document.addEventListener('click', async e => {
    const btn = e.target.closest('[data-action]');
    if (btn) {
      const action = btn.dataset.action;
      if (action === 'copy') {
        const ok = await copyText(btn.dataset.copy);
        toast(ok ? btn.dataset.done || '복사했어요' : '복사가 안 됐어요. 길게 눌러 직접 복사해 주세요.');
      } else if (action === 'share') {
        share(btn.dataset.hash);
      } else if (action === 'export-csv') {
        exportCsv(await Storage.listApplications());
      } else if (action === 'copy-csv') {
        const ok = await copyText(csvText(await Storage.listApplications()));
        toast(ok ? 'CSV 내용을 복사했어요. 구글 시트에 붙여 넣으면 표로 들어가요.' : '복사가 안 됐어요.');
      } else if (action === 'clear-data') {
        // 확인 창(confirm) 대신 두 번 누르기: 첫 클릭은 경고, 10초 안에 다시 누르면 지워요
        if (btn.dataset.armed === '1') { await Storage.clearAll(); toast('지웠어요'); render(); return; }
        btn.dataset.armed = '1';
        btn.innerHTML = `${icon('circle-alert')} 정말 지울까요? 다시 누르면 지워져요`;
        refreshIcons();
        setTimeout(() => { if (btn.isConnected) { btn.dataset.armed = '0'; btn.innerHTML = `${icon('x')} 이 브라우저 데이터 지우기`; refreshIcons(); } }, 10000);
      }
      return;
    }
    if (e.target.closest('.menu-toggle')) { toggleMobileMenu(); return; }
    // 같은 해시를 다시 누르면 hashchange 가 안 나므로 맨 위로
    const a = e.target.closest('a[href^="#/"]');
    if (a && a.getAttribute('href') === location.hash) { e.preventDefault(); render(); }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeMobileMenu();
  });

  document.addEventListener('submit', async e => {
    const form = e.target;
    if (form.dataset.form !== 'notify') return;
    e.preventDefault();
    const phoneEl = form.querySelector('input[name="phone"]');
    const err = form.querySelector('.error');
    const agree = form.querySelector('input[name="agree"]');
    phoneEl.value = formatPhone(phoneEl.value);
    if (!isValidPhone(phoneEl.value)) { err.classList.add('show'); phoneEl.setAttribute('aria-invalid', 'true'); phoneEl.focus(); return; }
    if (!agree.checked) { toast('안내 문자 수신에 동의해 주세요'); agree.focus(); return; }
    err.classList.remove('show'); phoneEl.removeAttribute('aria-invalid');
    const sub = form.querySelector('button[type="submit"]');
    sub.disabled = true;
    try {
      await Storage.saveNotifyRequest({ id: uid(), createdAt: new Date().toISOString(), name: form.querySelector('input[name="name"]').value.trim(), phone: phoneEl.value, round: 2 });
      form.innerHTML = `<div class="form-alert form-alert-info" role="status" style="margin:0">${icon('circle-check')}<div><b>알림 신청이 끝났어요.</b>2회 접수가 열리면 ${esc(phoneEl.value)}로 가장 먼저 알려 드려요.</div></div>`;
      refreshIcons();
    } catch (err2) {
      sub.disabled = false;
      toast('저장하는 중 문제가 생겼어요. 다시 눌러 주세요.');
    }
  });

  document.addEventListener('input', e => {
    if (e.target.matches('form[data-form="notify"] input[name="phone"]')) e.target.value = formatPhone(e.target.value);
  });

  /* ---------- 푸터 문의처 ---------- */
  function renderFooterContact() {
    const c = SITE.contact;
    $('#footerContact').innerHTML = `
      <li>카카오톡 채널 "${esc(c.kakaoChannel)}"</li>
      <li><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></li>
      <li>${esc(c.hours)}</li>`;
  }

  /* ---------- 시작 ---------- */
  function init() {
    renderFooterContact();
    rewriteLinks(document.body);
    loadKakaoSdk();
    window.addEventListener('hashchange', render);
    render();
    // 테스트용 콘솔 도구
    window.CEO101 = { Storage, render, resetData: async () => { await Storage.clearAll(); render(); } };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
